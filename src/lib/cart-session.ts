import 'server-only';

import crypto from 'crypto';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';

const CART_COOKIE_NAME = 'bl_cart_session';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSigningKey(): Buffer | null {
  const baseSecret =
    process.env.CRON_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!baseSecret) return null;
  return crypto.createHash('sha256').update(`bl-cart-session:${baseSecret}`).digest();
}

function signSessionId(sessionId: string): string | null {
  const key = getSigningKey();
  if (!key) return null;
  const sig = crypto.createHmac('sha256', key).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

export async function getVerifiedCartSessionId(): Promise<string | null> {
  const key = getSigningKey();
  if (!key) return null;

  const store = await cookies();
  const raw = store.get(CART_COOKIE_NAME)?.value;
  if (!raw) return null;

  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!UUID_RE.test(sessionId) || !sig) return null;

  const expected = crypto.createHmac('sha256', key).update(sessionId).digest('hex');
  const bufA = Buffer.from(sig, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  return sessionId;
}

export async function setVerifiedCartSessionCookie(sessionId: string): Promise<void> {
  const signed = signSessionId(sessionId);
  if (!signed) return;

  const store = await cookies();
  store.set(CART_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

/**
 * Server-only helper (not exposed as a public Server Action).
 */
export async function markCartConverted(
  sessionId: string | null | undefined,
  orderId: string
): Promise<void> {
  if (!sessionId || !UUID_RE.test(sessionId)) return;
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
