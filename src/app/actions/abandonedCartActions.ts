'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeIndianPhone } from '@/lib/whatsapp/phone';
import { z } from 'zod';

const leadSchema = z.object({
  sessionId: z.string().uuid().optional().nullable(),
  email: z.string().email().max(254).optional().or(z.literal('')),
  phone: z.string().min(8).max(20),
  customerName: z.string().max(120).optional().or(z.literal('')),
  whatsappOptIn: z.boolean(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        name: z.string().max(200),
        quantity: z.number().int().min(1).max(99),
        unitPrice: z.number().min(0),
      })
    )
    .min(1),
});

export async function upsertAbandonedCartLead(input: {
  sessionId?: string | null;
  email?: string;
  phone: string;
  customerName?: string;
  whatsappOptIn: boolean;
  items: Array<{ productId: string; name: string; quantity: number; unitPrice: number }>;
}): Promise<{ success: boolean; sessionId?: string; error?: string }> {
  try {
    const parsed = leadSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Invalid cart lead data.' };
    }

    if (!parsed.data.whatsappOptIn) {
      return { success: true };
    }

    const normalizedPhone = normalizeIndianPhone(parsed.data.phone);
    if (!normalizedPhone) {
      return { success: false, error: 'Please enter a valid WhatsApp number.' };
    }

    const rl = await rateLimit(`abandonedCart:${normalizedPhone}`, 10, 60_000);
    if (!rl.success) {
      return { success: true };
    }

    const supabase = createAdminClient();
    const nowIso = new Date().toISOString();
    let sessionId = parsed.data.sessionId || null;

    if (sessionId) {
      const { data: existingSession } = await supabase
        .from('cart_sessions')
        .select('session_id')
        .eq('session_id', sessionId)
        .maybeSingle();

      if (existingSession) {
        await supabase
          .from('cart_sessions')
          .update({
            email: parsed.data.email || null,
            phone: normalizedPhone,
            items: parsed.data.items,
            status: 'active',
            updated_at: nowIso,
          })
          .eq('session_id', sessionId);
      } else {
        sessionId = null;
      }
    }

    if (!sessionId) {
      const { data: createdSession, error: sessionErr } = await supabase
        .from('cart_sessions')
        .insert({
          email: parsed.data.email || null,
          phone: normalizedPhone,
          items: parsed.data.items,
          status: 'active',
          updated_at: nowIso,
        })
        .select('session_id')
        .single();

      if (sessionErr || !createdSession) {
        console.error('[AbandonedCart] Failed to create cart_session:', sessionErr?.message);
        return { success: false, error: 'Unable to save reminder preference.' };
      }

      sessionId = createdSession.session_id;
    }

    const { data: existingLead } = await supabase
      .from('abandoned_cart_leads')
      .select('id, status')
      .eq('session_id', sessionId)
      .maybeSingle();

    if (existingLead) {
      if (existingLead.status !== 'recovered') {
        await supabase
          .from('abandoned_cart_leads')
          .update({
            email: parsed.data.email || null,
            phone: normalizedPhone,
            customer_name: parsed.data.customerName || null,
            cart_items: parsed.data.items,
            whatsapp_opt_in: true,
            updated_at: nowIso,
          })
          .eq('id', existingLead.id);
      }
    } else {
      const { error: leadErr } = await supabase.from('abandoned_cart_leads').insert({
        session_id: sessionId,
        email: parsed.data.email || null,
        phone: normalizedPhone,
        customer_name: parsed.data.customerName || null,
        cart_items: parsed.data.items,
        status: 'pending',
        whatsapp_opt_in: true,
        whatsapp_status: 'pending',
        updated_at: nowIso,
      });

      if (leadErr) {
        console.error('[AbandonedCart] Failed to insert lead:', leadErr.message);
        return { success: false, error: 'Unable to save reminder preference.' };
      }
    }

    return { success: true, sessionId: sessionId || undefined };
  } catch (err) {
    console.error('[AbandonedCart] Unexpected error:', err);
    return { success: false, error: 'Unexpected error saving reminder.' };
  }
}

export async function markCartConverted(sessionId: string | null | undefined, orderId: string) {
  if (!sessionId) return;
  try {
    const supabase = createAdminClient();
    const nowIso = new Date().toISOString();

    await supabase
      .from('cart_sessions')
      .update({ status: 'converted', updated_at: nowIso })
      .eq('session_id', sessionId);

    await supabase
      .from('abandoned_cart_leads')
      .update({
        status: 'recovered',
        recovered_order_id: orderId,
        updated_at: nowIso,
      })
      .eq('session_id', sessionId);
  } catch (err) {
    console.error('[AbandonedCart] Failed to mark cart converted:', err);
  }
}
