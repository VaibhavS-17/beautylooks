'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { z } from 'zod';

import { normalizeIndianPhone } from '@/lib/whatsapp/phone';
import { updateEmailPreferencesByEmail } from '@/lib/emailPreferences';

const restockSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
  email: z.string().email('Invalid email address').max(254),
  phone: z.string().max(20).optional().or(z.literal('')),
  whatsappOptIn: z.boolean().optional(),
});

export async function subscribeRestockNotification({
  productId,
  email,
  phone,
  whatsappOptIn,
}: {
  productId: string;
  email: string;
  phone?: string;
  whatsappOptIn?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const parsed = restockSchema.safeParse({ productId, email, phone, whatsappOptIn });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Please check your details and try again.' };
    }

    let normalizedPhone: string | null = null;
    const optedIn = Boolean(parsed.data.whatsappOptIn);
    if (optedIn) {
      normalizedPhone = normalizeIndianPhone(parsed.data.phone);
      if (!normalizedPhone) {
        return { success: false, error: 'Please enter a valid WhatsApp phone number.' };
      }
    }

    const supabase = createAdminClient();
    const normalizedEmail = parsed.data.email.toLowerCase().trim();

    const ip = await getClientIp();
    const [ipRl, emailRl] = await Promise.all([
      rateLimit(`restock:ip:${ip}`, 10, 60_000, { failClosed: true }),
      rateLimit(`restock:email:${ip}:${normalizedEmail}`, 5, 60_000, { failClosed: true }),
    ]);
    if (!ipRl.success || !emailRl.success) {
      return { success: false, error: 'Too many requests. Please try again later.' };
    }

    // If the user explicitly re-subscribes to a restock alert, ensure global restock_opt_in is enabled
    await updateEmailPreferencesByEmail(normalizedEmail, { restockOptIn: true });

    // Check for existing active (pending) subscription
    const { data: existing } = await supabase
      .from('restock_notifications')
      .select('id, whatsapp_opt_in')
      .eq('product_id', productId)
      .eq('email', normalizedEmail)
      .eq('status', 'pending')
      .maybeSingle();

    if (existing) {
      // Allow adding WhatsApp opt-in to an existing pending email subscription
      if (optedIn && normalizedPhone) {
        await supabase
          .from('restock_notifications')
          .update({
            phone: normalizedPhone,
            whatsapp_opt_in: true,
            whatsapp_status: 'pending',
          })
          .eq('id', existing.id);
      }
      return { success: true };
    }

    // Insert new subscription
    const { error } = await supabase
      .from('restock_notifications')
      .insert({
        product_id: productId,
        email: normalizedEmail,
        phone: normalizedPhone,
        whatsapp_opt_in: optedIn,
        whatsapp_status: optedIn ? 'pending' : 'not_requested',
        status: 'pending',
      });

    if (error) {
      // Handle unique constraint violation gracefully
      if (error.code === '23505') {
        return { success: true };
      }
      console.error('Restock notification subscription error:', error.code || error.message);
      return { success: false, error: "Couldn't sign you up right now. Please try again." };
    }

    return { success: true };
  } catch (err) {
    console.error('Unexpected error in subscribeRestockNotification:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred.' };
  }
}
