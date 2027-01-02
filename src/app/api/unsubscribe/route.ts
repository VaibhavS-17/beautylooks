import { NextResponse } from 'next/server';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import {
  updateEmailPreferencesByEmail,
  verifyUnsubscribeToken,
} from '@/lib/emailPreferences';

/**
 * RFC 8058 one-click unsubscribe endpoint for Gmail / Apple Mail / Yahoo.
 * Email clients send a POST with `List-Unsubscribe=One-Click` to the URL
 * specified in the `List-Unsubscribe` header.
 */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get('token');

    const verified = verifyUnsubscribeToken(token);
    if (!verified) {
      return NextResponse.json({ error: 'Invalid or expired token' }, { status: 400 });
    }

    const ip = await getClientIp();
    const rl = await rateLimit(`unsub-api:ip:${ip}`, 30, 60_000, { failClosed: true });
    if (!rl.success) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const updates =
      verified.category === 'restock'
        ? { restockOptIn: false }
        : verified.category === 'promotional'
          ? { promotionalOptIn: false }
          : { restockOptIn: false, promotionalOptIn: false };

    const result = await updateEmailPreferencesByEmail(verified.email, updates);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to unsubscribe' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      category: verified.category,
    });
  } catch (err) {
    console.error('[UnsubscribeAPI] Unexpected error:', err instanceof Error ? err.message : 'Unknown error');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
