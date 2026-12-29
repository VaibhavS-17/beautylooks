import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getShiprocketConfig } from '@/lib/shipping/config';
import {
  processShiprocketWebhookEvent,
  type ShiprocketWebhookPayload,
} from '@/lib/shipping/service';

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Shiprocket tracking webhook handler.
 * Configure URL: https://<your-domain>/api/webhooks/shipping
 * Security header: x-api-key matched against SHIPROCKET_WEBHOOK_SECRET
 */
export async function POST(req: Request) {
  try {
    const { webhookSecret } = getShiprocketConfig();
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'SHIPROCKET_WEBHOOK_SECRET not configured' },
        { status: 500 }
      );
    }

    const providedKey = req.headers.get('x-api-key')?.trim() || '';
    if (!providedKey || !timingSafeEquals(providedKey, webhookSecret)) {
      return NextResponse.json({ error: 'Invalid webhook token' }, { status: 401 });
    }

    const rawBody = await req.text();
    let payload: ShiprocketWebhookPayload;
    try {
      payload = JSON.parse(rawBody) as ShiprocketWebhookPayload;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const result = await processShiprocketWebhookEvent(payload);
    return NextResponse.json({ status: 'ok', ...result }, { status: 200 });
  } catch (err) {
    console.error('[Shiprocket Webhook] Processing error:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
}
