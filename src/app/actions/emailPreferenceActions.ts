'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import {
  normalizeEmail,
  updateEmailPreferencesByEmail,
  verifyUnsubscribeToken,
  type EmailPreferenceRecord,
} from '@/lib/emailPreferences';

const emailSchema = z.string().trim().email('Please enter a valid email address.').max(254);

const preferencesSchema = z.object({
  promotionalOptIn: z.boolean(),
  restockOptIn: z.boolean(),
});

const tokenPreferencesSchema = z.object({
  token: z.string().min(10, 'Invalid unsubscribe link.').max(2048),
  promotionalOptIn: z.boolean(),
  restockOptIn: z.boolean(),
});

/**
 * Public newsletter signup from Footer.
 * Rate-limited and saves directly to email_preferences with promotional_opt_in = true.
 */
export async function subscribeNewsletter(
  email: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Invalid email address.' };
    }

    const normalized = normalizeEmail(parsed.data);
    const ip = await getClientIp();
    const [ipRl, emailRl] = await Promise.all([
      rateLimit(`newsletter:ip:${ip}`, 10, 60_000, { failClosed: true }),
      rateLimit(`newsletter:email:${ip}:${normalized}`, 5, 60_000, { failClosed: true }),
    ]);

    if (!ipRl.success || !emailRl.success) {
      return { success: false, error: 'Too many requests. Please try again in a minute.' };
    }

    const result = await updateEmailPreferencesByEmail(normalized, {
      promotionalOptIn: true,
      markNewsletterSubscribed: true,
    });

    if (!result.success) {
      return { success: false, error: result.error || 'Could not subscribe right now.' };
    }

    return { success: true };
  } catch (err) {
    console.error('[Newsletter] Unexpected error:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred. Please try again.' };
  }
}

/**
 * Updates email preferences for the currently logged-in user (/account/profile).
 */
export async function updateMyEmailPreferences(input: {
  promotionalOptIn: boolean;
  restockOptIn: boolean;
}): Promise<{ success: boolean; preferences?: EmailPreferenceRecord; error?: string }> {
  try {
    const parsed = preferencesSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: 'Please choose valid email preferences.' };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !user.email) {
      return { success: false, error: 'Please sign in to continue.' };
    }

    const result = await updateEmailPreferencesByEmail(user.email, {
      promotionalOptIn: parsed.data.promotionalOptIn,
      restockOptIn: parsed.data.restockOptIn,
      userId: user.id,
    });

    if (result.success) {
      revalidatePath('/account/profile');
    }

    return result;
  } catch (err) {
    console.error('[EmailPreferenceActions] Error updating user preferences:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred.' };
  }
}

/**
 * Updates email preferences using a signed token from an email link (/unsubscribe).
 */
export async function updatePreferencesByToken(input: {
  token: string;
  promotionalOptIn: boolean;
  restockOptIn: boolean;
}): Promise<{ success: boolean; preferences?: EmailPreferenceRecord; error?: string }> {
  try {
    const parsed = tokenPreferencesSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Please try again.' };
    }

    const verified = verifyUnsubscribeToken(parsed.data.token);
    if (!verified) {
      return { success: false, error: 'This unsubscribe link is invalid or has expired.' };
    }

    const ip = await getClientIp();
    const rl = await rateLimit(`unsub:ip:${ip}`, 20, 60_000, { failClosed: true });
    if (!rl.success) {
      return { success: false, error: 'Too many requests. Please try again in a minute.' };
    }

    return await updateEmailPreferencesByEmail(verified.email, {
      promotionalOptIn: parsed.data.promotionalOptIn,
      restockOptIn: parsed.data.restockOptIn,
    });
  } catch (err) {
    console.error('[EmailPreferenceActions] Error updating preferences by token:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred.' };
  }
}
