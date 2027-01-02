import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
// WhatsApp automation temporarily disabled — re-enable later
// import { getWhatsAppSettings } from '@/lib/whatsapp/config';
// import { notifyAbandonedCartLead } from '@/lib/whatsapp/service';

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = req.headers.get('authorization') || '';
  const expected = `Bearer ${secret}`;

  const bufA = Buffer.from(authHeader, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function handleAbandonedCartCron(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();

    // Opportunistically prune stale rate_limits rows (>24h old)
    const rateLimitCutoffIso = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const { error: cleanupErr } = await supabase
      .from('rate_limits')
      .delete()
      .lt('last_reset', rateLimitCutoffIso);
    if (cleanupErr) {
      console.warn('[Cron] Failed to prune stale rate_limits:', cleanupErr.message);
    }

    // WhatsApp automation temporarily disabled — re-enable later
    return NextResponse.json({
      status: 'skipped',
      reason: 'WhatsApp automation is temporarily disabled.',
      processed: 0,
    });

    /*
    const settings = await getWhatsAppSettings();
    if (!settings.is_enabled || !settings.notify_abandoned_cart) {
      return NextResponse.json({
        status: 'skipped',
        reason: 'Abandoned cart WhatsApp reminders are disabled.',
        processed: 0,
      });
    }

    const delayMinutes = Math.max(15, Number(settings.abandoned_cart_delay_minutes || 60));
    const cutoffIso = new Date(Date.now() - delayMinutes * 60_000).toISOString();

    const { data: leads, error } = await supabase
      .from('abandoned_cart_leads')
      .select('id')
      .eq('status', 'pending')
      .eq('whatsapp_opt_in', true)
      .eq('whatsapp_status', 'pending')
      .lte('created_at', cutoffIso)
      .order('created_at', { ascending: true })
      .limit(50);

    if (error) {
      console.error('[Cron] Failed to query abandoned cart leads:', error.message);
      return NextResponse.json({ error: 'Database query failed' }, { status: 500 });
    }

    if (!leads || leads.length === 0) {
      return NextResponse.json({
        status: 'ok',
        processed: 0,
        sent: 0,
        dryRun: 0,
        failed: 0,
      });
    }

    let sent = 0;
    let dryRun = 0;
    let failed = 0;

    for (const lead of leads) {
      const result = await notifyAbandonedCartLead(lead.id);
      if (result.status === 'sent' || result.status === 'duplicate') {
        sent++;
      } else if (result.status === 'dry_run') {
        dryRun++;
      } else if (result.status === 'failed') {
        failed++;
      }
    }

    return NextResponse.json({
      status: 'ok',
      processed: leads.length,
      sent,
      dryRun,
      failed,
    });
    */
  } catch (err) {
    console.error('[Cron] Unexpected error processing abandoned carts:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return handleAbandonedCartCron(req);
}

export async function POST(req: Request) {
  return handleAbandonedCartCron(req);
}
