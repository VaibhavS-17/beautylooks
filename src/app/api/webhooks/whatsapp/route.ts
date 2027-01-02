import { NextResponse } from 'next/server';
// WhatsApp automation temporarily disabled — re-enable later
/*
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { getMetaConfig } from '@/lib/whatsapp/config';

const STATUS_RANK: Record<string, number> = {
  dry_run: 0,
  skipped: 0,
  queued: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
*/

/**
 * Meta WhatsApp Cloud API Webhook Verification (GET handshake)
 */
export async function GET(_req: Request) {
  // WhatsApp automation temporarily disabled — re-enable later
  return NextResponse.json(
    { status: 'disabled', message: 'WhatsApp automation is temporarily disabled.' },
    { status: 503 }
  );
  /*
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token') || '';
  const challenge = searchParams.get('hub.challenge') || '';

  const { verifyToken } = getMetaConfig();
  if (!verifyToken) {
    return NextResponse.json({ error: 'Webhook verify token not configured' }, { status: 500 });
  }

  if (mode === 'subscribe' && timingSafeEquals(token, verifyToken)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
  */
}

/*
interface MetaStatusEvent {
  id?: string;
  status?: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp?: string;
  errors?: Array<{
    code?: number | string;
    title?: string;
    message?: string;
    error_data?: { details?: string };
  }>;
}

interface MetaWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        statuses?: MetaStatusEvent[];
      };
    }>;
  }>;
}
*/

/**
 * Meta WhatsApp Cloud API Delivery Status Webhook (POST)
 */
export async function POST(_req: Request) {
  // WhatsApp automation temporarily disabled — re-enable later
  return NextResponse.json(
    { status: 'disabled', message: 'WhatsApp automation is temporarily disabled.' },
    { status: 503 }
  );
  /*
  try {
    const rawBody = await req.text();
    const { appSecret } = getMetaConfig();

    if (!appSecret) {
      return NextResponse.json({ error: 'WHATSAPP_APP_SECRET not configured' }, { status: 500 });
    }

    const signatureHeader = req.headers.get('x-hub-signature-256') || '';
    const expectedSignature =
      'sha256=' +
      crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');

    if (!timingSafeEquals(signatureHeader, expectedSignature)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    let payload: MetaWebhookPayload = {};
    try {
      payload = JSON.parse(rawBody) as MetaWebhookPayload;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const entries = payload.entry || [];
    const statuses: MetaStatusEvent[] = [];
    for (const entry of entries) {
      for (const change of entry.changes || []) {
        for (const ev of change.value?.statuses || []) {
          statuses.push(ev);
        }
      }
    }

    if (statuses.length === 0) {
      return NextResponse.json({ status: 'ok', updated: 0 });
    }

    const supabase = createAdminClient();
    for (const ev of statuses) {
          const wamid = ev.id;
          const nextStatus = ev.status;
          if (!wamid || !nextStatus) continue;

          const { data: existing } = await supabase
            .from('whatsapp_logs')
            .select('id, status')
            .eq('meta_message_id', wamid)
            .maybeSingle();

          if (!existing) continue;

          const eventIso = ev.timestamp && !Number.isNaN(Number(ev.timestamp))
            ? new Date(Number(ev.timestamp) * 1000).toISOString()
            : new Date().toISOString();

          const updatePayload: Record<string, unknown> = {
            updated_at: new Date().toISOString(),
          };

          if (nextStatus === 'failed') {
            // Do not overwrite already delivered/read statuses with a late failed event
            if (existing.status === 'delivered' || existing.status === 'read') continue;
            const firstErr = ev.errors?.[0];
            updatePayload.status = 'failed';
            updatePayload.failed_at = eventIso;
            updatePayload.error_code = firstErr?.code !== undefined ? String(firstErr.code) : null;
            updatePayload.error_message =
              firstErr?.error_data?.details || firstErr?.message || firstErr?.title || 'Delivery failed';
          } else {
            const currentRank = STATUS_RANK[existing.status] ?? 0;
            const nextRank = STATUS_RANK[nextStatus] ?? 0;
            if (nextRank <= currentRank && existing.status !== 'failed') continue;

            updatePayload.status = nextStatus;
            if (nextStatus === 'sent') updatePayload.sent_at = eventIso;
            if (nextStatus === 'delivered') updatePayload.delivered_at = eventIso;
            if (nextStatus === 'read') updatePayload.read_at = eventIso;
          }

          await supabase
            .from('whatsapp_logs')
            .update(updatePayload)
            .eq('id', existing.id);
    }

    return NextResponse.json({ status: 'ok', updated: statuses.length });
  } catch (err) {
    console.error('[WhatsApp Webhook] Processing error:', err);
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
  */
}
