'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { getVerifiedCartSessionId, setVerifiedCartSessionCookie } from '@/lib/cart-session';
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
        unitPrice: z.number().min(0).max(1_000_000),
      })
    )
    .min(1)
    .max(50),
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
      return { success: false, error: parsed.error.issues[0]?.message || 'Please check your contact details and try again.' };
    }

    if (!parsed.data.whatsappOptIn) {
      return { success: true };
    }

    const normalizedPhone = normalizeIndianPhone(parsed.data.phone);
    if (!normalizedPhone) {
      return { success: false, error: 'Please enter a valid WhatsApp number.' };
    }

    const ip = await getClientIp();
    const [ipLimit, phoneLimit] = await Promise.all([
      rateLimit(`abandonedCart:ip:${ip}`, 5, 60_000, { failClosed: true }),
      rateLimit(`abandonedCart:phone:${normalizedPhone}`, 3, 600_000, { failClosed: true }),
    ]);
    if (!ipLimit.success || !phoneLimit.success) {
      return { success: true };
    }

    const supabase = createAdminClient();

    // Ensure referenced products actually exist and are active
    const requestedProductIds = Array.from(new Set(parsed.data.items.map((i) => i.productId)));
    const { data: validProducts } = await supabase
      .from('products')
      .select('id')
      .in('id', requestedProductIds)
      .eq('is_active', true);

    if (!validProducts || validProducts.length !== requestedProductIds.length) {
      return { success: false, error: 'Please refresh your bag and try again.' };
    }

    const nowIso = new Date().toISOString();
    // Only trust a sessionId verified via HMAC-signed httpOnly cookie (never raw client input)
    let sessionId = await getVerifiedCartSessionId();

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

      const newSessionId = createdSession.session_id as string;
      sessionId = newSessionId;
      await setVerifiedCartSessionCookie(newSessionId);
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
