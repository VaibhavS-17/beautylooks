import 'server-only';

import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://beautylooksmumbai.in').replace(/\/+$/, '');

export type UnsubscribeCategory = 'restock' | 'promotional' | 'all';

export interface EmailPreferenceRecord {
  email: string;
  promotional_opt_in: boolean;
  restock_opt_in: boolean;
  newsletter_subscribed_at: string | null;
  unsubscribed_at: string | null;
}

interface UnsubscribeTokenPayload {
  e: string; // normalized email
  c?: UnsubscribeCategory; // default category that sent the email
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getSigningKey(): Buffer | null {
  const baseSecret =
    process.env.UNSUBSCRIBE_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!baseSecret) return null;
  return crypto.createHash('sha256').update(`bl-email-unsubscribe:${baseSecret}`).digest();
}

/**
 * Generates a stateless HMAC-SHA256 signed token for one-click unsubscribe links.
 */
export function createUnsubscribeToken(
  email: string,
  category: UnsubscribeCategory = 'all'
): string | null {
  const key = getSigningKey();
  if (!key) {
    console.warn('[EmailPreferences] No signing secret configured for unsubscribe tokens.');
    return null;
  }

  const normalized = normalizeEmail(email);
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return null;
  }

  const payload: UnsubscribeTokenPayload = { e: normalized, c: category };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', key).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

/**
 * Verifies an unsubscribe token using constant-time HMAC comparison.
 */
export function verifyUnsubscribeToken(token: string | null | undefined): {
  email: string;
  category: UnsubscribeCategory;
} | null {
  if (!token || typeof token !== 'string') return null;

  const key = getSigningKey();
  if (!key) return null;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto.createHmac('sha256', key).update(encodedPayload).digest('base64url');
  const bufA = Buffer.from(sig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<UnsubscribeTokenPayload>;

    if (!parsed.e || typeof parsed.e !== 'string') return null;
    const email = normalizeEmail(parsed.e);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;

    const category: UnsubscribeCategory =
      parsed.c === 'restock' || parsed.c === 'promotional' || parsed.c === 'all'
        ? parsed.c
        : 'all';

    return { email, category };
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrls(
  email: string,
  category: UnsubscribeCategory = 'all'
): { pageUrl: string | null; oneClickApiUrl: string | null; token: string | null } {
  const token = createUnsubscribeToken(email, category);
  if (!token) {
    return { pageUrl: null, oneClickApiUrl: null, token: null };
  }
  const encoded = encodeURIComponent(token);
  return {
    token,
    pageUrl: `${APP_URL}/unsubscribe?token=${encoded}`,
    oneClickApiUrl: `${APP_URL}/api/unsubscribe?token=${encoded}`,
  };
}

/**
 * Fetches preferences for an email address, defaulting both opt-ins to true if no row exists.
 */
export async function getEmailPreferencesByEmail(email: string): Promise<EmailPreferenceRecord> {
  const normalized = normalizeEmail(email);
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from('email_preferences')
    .select('email, promotional_opt_in, restock_opt_in, newsletter_subscribed_at, unsubscribed_at')
    .eq('email', normalized)
    .maybeSingle();

  if (error) {
    console.error('[EmailPreferences] Error fetching preferences:', error.message);
  }

  if (!data) {
    return {
      email: normalized,
      promotional_opt_in: true,
      restock_opt_in: true,
      newsletter_subscribed_at: null,
      unsubscribed_at: null,
    };
  }

  return data as EmailPreferenceRecord;
}

/**
 * Updates preferences for a normalized email address.
 * When restock_opt_in is set to false, any pending restock_notifications rows are marked 'unsubscribed'.
 */
export async function updateEmailPreferencesByEmail(
  email: string,
  updates: {
    promotionalOptIn?: boolean;
    restockOptIn?: boolean;
    userId?: string | null;
    markNewsletterSubscribed?: boolean;
  }
): Promise<{ success: boolean; preferences?: EmailPreferenceRecord; error?: string }> {
  try {
    const normalized = normalizeEmail(email);
    const supabase = createAdminClient();
    const current = await getEmailPreferencesByEmail(normalized);

    const nextPromo =
      typeof updates.promotionalOptIn === 'boolean'
        ? updates.promotionalOptIn
        : current.promotional_opt_in;
    const nextRestock =
      typeof updates.restockOptIn === 'boolean'
        ? updates.restockOptIn
        : current.restock_opt_in;

    const nowIso = new Date().toISOString();
    const allOptedOut = !nextPromo && !nextRestock;

    const row: Record<string, unknown> = {
      email: normalized,
      promotional_opt_in: nextPromo,
      restock_opt_in: nextRestock,
      unsubscribed_at: allOptedOut ? nowIso : null,
      updated_at: nowIso,
    };

    if (updates.userId) {
      row.user_id = updates.userId;
    }

    if (updates.markNewsletterSubscribed) {
      row.newsletter_subscribed_at = current.newsletter_subscribed_at || nowIso;
    }

    const { data, error } = await supabase
      .from('email_preferences')
      .upsert(row, { onConflict: 'email' })
      .select('email, promotional_opt_in, restock_opt_in, newsletter_subscribed_at, unsubscribed_at')
      .single();

    if (error) {
      console.error('[EmailPreferences] Error upserting preferences:', error.message);
      return { success: false, error: 'Failed to update email preferences.' };
    }

    // If the user opted out of restock notifications, cancel all pending alerts globally
    if (!nextRestock) {
      const { error: restockErr } = await supabase
        .from('restock_notifications')
        .update({ status: 'unsubscribed' })
        .eq('email', normalized)
        .eq('status', 'pending');

      if (restockErr) {
        console.warn('[EmailPreferences] Could not mark pending restock notifications as unsubscribed:', restockErr.message);
      }
    }

    return { success: true, preferences: data as EmailPreferenceRecord };
  } catch (err) {
    console.error('[EmailPreferences] Unexpected error:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred.' };
  }
}

/**
 * Returns a Set of lowercase email addresses from the input list that have opted OUT of the given category.
 */
export async function getOptedOutEmails(
  emails: string[],
  category: 'restock' | 'promotional'
): Promise<Set<string>> {
  const uniqueEmails = Array.from(new Set(emails.map(normalizeEmail).filter(Boolean)));
  if (uniqueEmails.length === 0) return new Set();

  const supabase = createAdminClient();
  const column = category === 'restock' ? 'restock_opt_in' : 'promotional_opt_in';

  const { data, error } = await supabase
    .from('email_preferences')
    .select('email')
    .in('email', uniqueEmails)
    .eq(column, false);

  if (error) {
    console.error(`[EmailPreferences] Error querying ${category} opt-outs:`, error.message);
    return new Set();
  }

  return new Set((data || []).map((row) => normalizeEmail(row.email)));
}

/**
 * Mask an email for safe display on public pages (e.g. j***@gmail.com).
 */
export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) return normalized;
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}
