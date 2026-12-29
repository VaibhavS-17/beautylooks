import { createAdminClient } from '@/lib/supabase/admin';
import {
  getAppBaseUrl,
  getMetaConfig,
  getWhatsAppSettings,
  isMetaConfigured,
  resolveAdminAlertNumbers,
  WhatsAppSettings,
} from './config';
import { buildWaMeUrl, formatInr, normalizeIndianPhone } from './phone';
import {
  buildBodyComponents,
  resolveTemplateName,
  TEMPLATE_REGISTRY,
  WhatsAppEventType,
} from './templates';

export interface SendResult {
  success: boolean;
  status: 'sent' | 'dry_run' | 'skipped' | 'failed' | 'duplicate';
  logId?: string;
  metaMessageId?: string;
  error?: string;
}

interface SendTemplateParams {
  eventType: WhatsAppEventType;
  recipientPhone: string | null | undefined;
  bodyParams: Array<string | number | null | undefined>;
  idempotencyKey?: string;
  orderId?: string | null;
  leadId?: string | null;
  productId?: string | null;
  contactMessageId?: string | null;
  triggeredBy?: 'system' | 'cron' | 'admin';
  ignoreToggle?: boolean;
  settings?: WhatsAppSettings;
}

interface GraphMessageResponse {
  messages?: Array<{ id?: string }>;
  error?: {
    message?: string;
    code?: number;
    error_data?: { details?: string };
  };
}

function shortOrderId(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callMetaMessagesApi(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: GraphMessageResponse }> {
  const { apiVersion, phoneNumberId, accessToken } = getMetaConfig();
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });

      const data = (await res.json().catch(() => ({}))) as GraphMessageResponse;

      if (res.ok) {
        return { ok: true, status: res.status, data };
      }

      // Retry once on rate limit or transient server error
      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        await delay(800);
        continue;
      }

      return { ok: false, status: res.status, data };
    } catch (err) {
      lastError = err;
      if (attempt < 2) {
        await delay(800);
        continue;
      }
    }
  }

  return {
    ok: false,
    status: 0,
    data: {
      error: {
        message: lastError instanceof Error ? lastError.message : 'Network error calling Meta API',
        code: 0,
      },
    },
  };
}

export async function sendWhatsAppTemplate(params: SendTemplateParams): Promise<SendResult> {
  const supabase = createAdminClient();
  const settings = params.settings ?? (await getWhatsAppSettings());
  const definition = TEMPLATE_REGISTRY[params.eventType];
  const templateName = resolveTemplateName(params.eventType, settings.template_overrides);
  const { templateLanguage } = getMetaConfig();

  // Check global / event toggles unless admin explicitly overrides
  if (!params.ignoreToggle) {
    if (!settings.is_enabled || !settings[definition.settingsToggle]) {
      return { success: true, status: 'skipped' };
    }
  }

  const normalizedPhone = normalizeIndianPhone(params.recipientPhone);
  const metaPayload = {
    messaging_product: 'whatsapp',
    to: normalizedPhone || String(params.recipientPhone || ''),
    type: 'template',
    template: {
      name: templateName,
      language: { code: templateLanguage },
      components: buildBodyComponents(params.bodyParams),
    },
  };

  if (!normalizedPhone) {
    try {
      await supabase.from('whatsapp_logs').insert({
        idempotency_key: params.idempotencyKey || null,
        event_type: params.eventType,
        template_name: templateName,
        recipient_phone: String(params.recipientPhone || 'missing'),
        payload: metaPayload,
        status: 'skipped',
        error_message: 'Invalid or missing recipient phone number',
        order_id: params.orderId || null,
        lead_id: params.leadId || null,
        product_id: params.productId || null,
        contact_message_id: params.contactMessageId || null,
        triggered_by: params.triggeredBy || 'system',
      });
    } catch {
      // Ignore duplicate / logging errors
    }
    return { success: false, status: 'skipped', error: 'Invalid or missing phone number' };
  }

  // Reserve idempotency log row first to prevent duplicate sends from webhook + server action races
  const isDryRun = settings.dry_run_mode || !isMetaConfigured();
  const initialStatus = isDryRun ? 'dry_run' : 'queued';

  const { data: logRow, error: insertError } = await supabase
    .from('whatsapp_logs')
    .insert({
      idempotency_key: params.idempotencyKey || null,
      event_type: params.eventType,
      template_name: templateName,
      recipient_phone: normalizedPhone,
      payload: metaPayload,
      status: initialStatus,
      order_id: params.orderId || null,
      lead_id: params.leadId || null,
      product_id: params.productId || null,
      contact_message_id: params.contactMessageId || null,
      triggered_by: params.triggeredBy || 'system',
      error_message: isDryRun
        ? isMetaConfigured()
          ? 'Dry-run mode enabled in Admin settings'
          : 'Meta API credentials not configured (logged as dry-run)'
        : null,
    })
    .select('id')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      return { success: true, status: 'duplicate' };
    }
    console.error('[WhatsApp] Failed to insert log row:', insertError.message);
    return { success: false, status: 'failed', error: insertError.message };
  }

  if (isDryRun) {
    return { success: true, status: 'dry_run', logId: logRow?.id };
  }

  const response = await callMetaMessagesApi(metaPayload);
  const nowIso = new Date().toISOString();

  if (response.ok) {
    const metaMessageId = response.data?.messages?.[0]?.id || null;
    await supabase
      .from('whatsapp_logs')
      .update({
        status: 'sent',
        meta_message_id: metaMessageId,
        sent_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', logRow.id);

    return {
      success: true,
      status: 'sent',
      logId: logRow.id,
      metaMessageId: metaMessageId || undefined,
    };
  }

  const errCode = response.data?.error?.code !== undefined
    ? String(response.data.error.code)
    : String(response.status || 'UNKNOWN');
  const errMsg =
    response.data?.error?.error_data?.details ||
    response.data?.error?.message ||
    `Meta API returned HTTP ${response.status}`;

  await supabase
    .from('whatsapp_logs')
    .update({
      status: 'failed',
      error_code: errCode,
      error_message: errMsg,
      failed_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', logRow.id);

  console.error(`[WhatsApp] Send failed (${params.eventType}):`, errCode, errMsg);
  return { success: false, status: 'failed', logId: logRow.id, error: errMsg };
}

/**
 * Direct test message helper used exclusively from /admin/whatsapp Test Send tab.
 */
export async function sendRawTestMessage(input: {
  to: string;
  mode: 'hello_world' | 'template' | 'text';
  templateName?: string;
  templateParams?: string[];
  text?: string;
}): Promise<SendResult> {
  const supabase = createAdminClient();
  const settings = await getWhatsAppSettings();
  const { templateLanguage } = getMetaConfig();

  const normalizedPhone = normalizeIndianPhone(input.to);
  if (!normalizedPhone) {
    return { success: false, status: 'skipped', error: 'Invalid recipient phone number' };
  }

  let payload: Record<string, unknown>;
  let eventType = 'test_send';
  let templateName: string | null = null;

  if (input.mode === 'hello_world') {
    templateName = 'hello_world';
    payload = {
      messaging_product: 'whatsapp',
      to: normalizedPhone,
      type: 'template',
      template: {
        name: 'hello_world',
        language: { code: 'en_US' },
      },
    };
  } else if (input.mode === 'template') {
    templateName = input.templateName?.trim() || 'bl_order_confirmed';
    payload = {
      messaging_product: 'whatsapp',
      to: normalizedPhone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateLanguage },
        components:
          input.templateParams && input.templateParams.length > 0
            ? buildBodyComponents(input.templateParams)
            : undefined,
      },
    };
  } else {
    eventType = 'test_text';
    payload = {
      messaging_product: 'whatsapp',
      to: normalizedPhone,
      type: 'text',
      text: {
        preview_url: true,
        body: input.text?.trim() || 'Test message from Beauty Looks Mumbai WhatsApp integration.',
      },
    };
  }

  const isDryRun = settings.dry_run_mode || !isMetaConfigured();

  const { data: logRow, error: insertError } = await supabase
    .from('whatsapp_logs')
    .insert({
      idempotency_key: null,
      event_type: eventType,
      template_name: templateName,
      recipient_phone: normalizedPhone,
      payload,
      status: isDryRun ? 'dry_run' : 'queued',
      triggered_by: 'admin',
      error_message: isDryRun
        ? isMetaConfigured()
          ? 'Dry-run mode enabled in Admin settings'
          : 'Meta API credentials not configured (logged as dry-run)'
        : null,
    })
    .select('id')
    .single();

  if (insertError) {
    return { success: false, status: 'failed', error: insertError.message };
  }

  if (isDryRun) {
    return { success: true, status: 'dry_run', logId: logRow.id };
  }

  const response = await callMetaMessagesApi(payload);
  const nowIso = new Date().toISOString();

  if (response.ok) {
    const metaMessageId = response.data?.messages?.[0]?.id || null;
    await supabase
      .from('whatsapp_logs')
      .update({
        status: 'sent',
        meta_message_id: metaMessageId,
        sent_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', logRow.id);

    return {
      success: true,
      status: 'sent',
      logId: logRow.id,
      metaMessageId: metaMessageId || undefined,
    };
  }

  const errCode = response.data?.error?.code !== undefined
    ? String(response.data.error.code)
    : String(response.status || 'UNKNOWN');
  const errMsg =
    response.data?.error?.error_data?.details ||
    response.data?.error?.message ||
    `Meta API returned HTTP ${response.status}`;

  await supabase
    .from('whatsapp_logs')
    .update({
      status: 'failed',
      error_code: errCode,
      error_message: errMsg,
      failed_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', logRow.id);

  return { success: false, status: 'failed', logId: logRow.id, error: errMsg };
}

// ─────────────────────────────────────────────────────────────
// Domain Notification Triggers (all fail-open & safe)
// ─────────────────────────────────────────────────────────────

interface OrderRowForWhatsApp {
  id: string;
  total_amount: number;
  status: string;
  shipping_address: Record<string, unknown> | null;
  courier_name?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
}

async function fetchOrderForWhatsApp(orderId: string): Promise<{
  order: OrderRowForWhatsApp | null;
  itemCount: number;
}> {
  const supabase = createAdminClient();
  const [{ data: order }, { data: items }] = await Promise.all([
    supabase
      .from('orders')
      .select('id, total_amount, status, shipping_address, courier_name, tracking_number, tracking_url')
      .eq('id', orderId)
      .maybeSingle(),
    supabase
      .from('order_items')
      .select('quantity')
      .eq('order_id', orderId),
  ]);

  const itemCount = (items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  return { order: (order as OrderRowForWhatsApp) || null, itemCount };
}

function extractCustomerDetails(shippingAddress: Record<string, unknown> | null) {
  const addr = shippingAddress || {};
  const fullName = String(addr.fullName || addr.name || 'Customer').trim() || 'Customer';
  const phone = String(addr.phone || '').trim();
  return { fullName, phone };
}

export async function notifyOrderConfirmed(
  orderId: string,
  options?: { isManual?: boolean }
): Promise<SendResult> {
  try {
    const settings = await getWhatsAppSettings();
    const { order, itemCount } = await fetchOrderForWhatsApp(orderId);
    if (!order) return { success: false, status: 'skipped', error: 'Order not found' };

    const { fullName, phone } = extractCustomerDetails(order.shipping_address);
    const appUrl = getAppBaseUrl();
    const orderUrl = `${appUrl}/account/orders/${order.id}`;
    const shortId = shortOrderId(order.id);
    const amountLabel = formatInr(Number(order.total_amount));

    const customerResult = await sendWhatsAppTemplate({
      eventType: 'order_confirmed',
      recipientPhone: phone,
      bodyParams: [fullName, shortId, amountLabel, orderUrl],
      idempotencyKey: options?.isManual
        ? `manual:${order.id}:order_confirmed:${Date.now()}`
        : `order:${order.id}:confirmed`,
      orderId: order.id,
      triggeredBy: options?.isManual ? 'admin' : 'system',
      ignoreToggle: options?.isManual,
      settings,
    });

    // Trigger admin alert(s) only on automatic confirmation
    if (!options?.isManual) {
      const adminNumbers = resolveAdminAlertNumbers(settings);
      const adminUrl = `${appUrl}/admin/orders`;
      await Promise.allSettled(
        adminNumbers.map((adminPhone) =>
          sendWhatsAppTemplate({
            eventType: 'admin_new_order',
            recipientPhone: adminPhone,
            bodyParams: [shortId, fullName, amountLabel, itemCount || 1, adminUrl],
            idempotencyKey: `order:${order.id}:admin_new_order:${adminPhone}`,
            orderId: order.id,
            triggeredBy: 'system',
            settings,
          })
        )
      );
    }

    return customerResult;
  } catch (err) {
    console.error('[WhatsApp] notifyOrderConfirmed error:', err);
    return {
      success: false,
      status: 'failed',
      error: err instanceof Error ? err.message : 'Unexpected error',
    };
  }
}

export async function notifyOrderStatusChange(
  orderId: string,
  status: 'shipped' | 'delivered' | 'cancelled' | 'failed',
  options?: {
    courierName?: string | null;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
    isManual?: boolean;
  }
): Promise<SendResult> {
  try {
    const settings = await getWhatsAppSettings();
    const { order } = await fetchOrderForWhatsApp(orderId);
    if (!order) return { success: false, status: 'skipped', error: 'Order not found' };

    const { fullName, phone } = extractCustomerDetails(order.shipping_address);
    const appUrl = getAppBaseUrl();
    const shortId = shortOrderId(order.id);
    const orderUrl = `${appUrl}/account/orders/${order.id}`;

    let eventType: WhatsAppEventType;
    let bodyParams: Array<string | number>;

    if (status === 'shipped') {
      eventType = 'order_shipped';
      const courier = options?.courierName || order.courier_name || 'our courier partner';
      const tracking =
        options?.trackingUrl ||
        order.tracking_url ||
        options?.trackingNumber ||
        order.tracking_number ||
        orderUrl;
      bodyParams = [fullName, shortId, courier, tracking];
    } else if (status === 'delivered') {
      eventType = 'order_delivered';
      bodyParams = [fullName, shortId, orderUrl];
    } else if (status === 'cancelled') {
      eventType = 'order_cancelled';
      const supportUrl = buildWaMeUrl(null, `Hi, I have a question about cancelled order #${shortId}`);
      bodyParams = [fullName, shortId, supportUrl];
    } else {
      eventType = 'payment_failed';
      bodyParams = [fullName, shortId, `${appUrl}/checkout`];
    }

    return await sendWhatsAppTemplate({
      eventType,
      recipientPhone: phone,
      bodyParams,
      idempotencyKey: options?.isManual
        ? `manual:${order.id}:${eventType}:${Date.now()}`
        : `order:${order.id}:${eventType === 'payment_failed' ? 'payment_failed' : status}`,
      orderId: order.id,
      triggeredBy: options?.isManual ? 'admin' : 'system',
      ignoreToggle: options?.isManual,
      settings,
    });
  } catch (err) {
    console.error('[WhatsApp] notifyOrderStatusChange error:', err);
    return {
      success: false,
      status: 'failed',
      error: err instanceof Error ? err.message : 'Unexpected error',
    };
  }
}

export async function notifyRestockWhatsApp(
  productId: string,
  product: { name: string; slug: string; price: number; salePrice: number | null }
): Promise<void> {
  try {
    const settings = await getWhatsAppSettings();
    if (!settings.is_enabled || !settings.notify_restock_alert) {
      return;
    }

    const supabase = createAdminClient();
    const { data: subscribers, error } = await supabase
      .from('restock_notifications')
      .select('id, phone')
      .eq('product_id', productId)
      .eq('whatsapp_opt_in', true)
      .eq('whatsapp_status', 'pending');

    if (error) {
      console.error('[WhatsApp] Error fetching restock WhatsApp subscribers:', error.message);
      return;
    }

    if (!subscribers || subscribers.length === 0) return;

    const appUrl = getAppBaseUrl();
    const productUrl = `${appUrl}/products/${product.slug}`;
    const displayPrice = formatInr(product.salePrice ?? product.price);

    for (const sub of subscribers) {
      const result = await sendWhatsAppTemplate({
        eventType: 'restock_alert',
        recipientPhone: sub.phone,
        bodyParams: [product.name, displayPrice, productUrl],
        idempotencyKey: `restock:${sub.id}`,
        productId,
        triggeredBy: 'system',
        settings,
      });

      const nextStatus =
        result.status === 'sent' || result.status === 'dry_run' || result.status === 'duplicate'
          ? 'sent'
          : result.status === 'skipped'
          ? 'skipped'
          : 'failed';

      await supabase
        .from('restock_notifications')
        .update({ whatsapp_status: nextStatus })
        .eq('id', sub.id);
    }
  } catch (err) {
    console.error('[WhatsApp] notifyRestockWhatsApp error:', err);
  }
}

export async function notifyAbandonedCartLead(
  leadId: string,
  options?: { isManual?: boolean }
): Promise<SendResult> {
  try {
    const settings = await getWhatsAppSettings();
    const supabase = createAdminClient();

    const { data: lead, error } = await supabase
      .from('abandoned_cart_leads')
      .select('id, customer_name, phone, cart_items, status, whatsapp_opt_in')
      .eq('id', leadId)
      .maybeSingle();

    if (error || !lead) {
      return { success: false, status: 'skipped', error: 'Abandoned cart lead not found' };
    }

    if (!options?.isManual && (!lead.whatsapp_opt_in || lead.status === 'recovered')) {
      return { success: true, status: 'skipped' };
    }

    const items = Array.isArray(lead.cart_items)
      ? (lead.cart_items as Array<{ name?: string; quantity?: number }>)
      : [];
    const firstName = items[0]?.name || 'beauty essentials';
    const extraCount = items.length - 1;
    const itemSummary =
      extraCount > 0 ? `${firstName} + ${extraCount} more` : firstName;

    const appUrl = getAppBaseUrl();
    const result = await sendWhatsAppTemplate({
      eventType: 'abandoned_cart_reminder',
      recipientPhone: lead.phone,
      bodyParams: [lead.customer_name || 'there', itemSummary, `${appUrl}/checkout`],
      idempotencyKey: options?.isManual
        ? `manual:abandoned:${lead.id}:${Date.now()}`
        : `abandoned:${lead.id}:reminder1`,
      leadId: lead.id,
      triggeredBy: options?.isManual ? 'admin' : 'cron',
      ignoreToggle: options?.isManual,
      settings,
    });

    const nowIso = new Date().toISOString();
    if (result.status === 'sent' || result.status === 'dry_run' || result.status === 'duplicate') {
      await supabase
        .from('abandoned_cart_leads')
        .update({
          status: 'whatsapp_sent',
          whatsapp_status: 'sent',
          reminder_sent_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', lead.id);
    } else if (result.status === 'failed' || result.status === 'skipped') {
      await supabase
        .from('abandoned_cart_leads')
        .update({
          whatsapp_status: result.status,
          updated_at: nowIso,
        })
        .eq('id', lead.id);
    }

    return result;
  } catch (err) {
    console.error('[WhatsApp] notifyAbandonedCartLead error:', err);
    return {
      success: false,
      status: 'failed',
      error: err instanceof Error ? err.message : 'Unexpected error',
    };
  }
}

export async function notifyAdminNewContact(contactMessageId: string): Promise<void> {
  try {
    const settings = await getWhatsAppSettings();
    if (!settings.is_enabled || !settings.notify_admin_new_contact) {
      return;
    }

    const adminNumbers = resolveAdminAlertNumbers(settings);
    if (adminNumbers.length === 0) return;

    const supabase = createAdminClient();
    const { data: msg } = await supabase
      .from('contact_messages')
      .select('id, name, phone, subject')
      .eq('id', contactMessageId)
      .maybeSingle();

    if (!msg) return;

    const adminUrl = `${getAppBaseUrl()}/admin/messages`;
    await Promise.allSettled(
      adminNumbers.map((adminPhone) =>
        sendWhatsAppTemplate({
          eventType: 'admin_new_contact',
          recipientPhone: adminPhone,
          bodyParams: [msg.name, msg.subject, msg.phone || 'Not provided', adminUrl],
          idempotencyKey: `contact:${msg.id}:admin:${adminPhone}`,
          contactMessageId: msg.id,
          triggeredBy: 'system',
          settings,
        })
      )
    );
  } catch (err) {
    console.error('[WhatsApp] notifyAdminNewContact error:', err);
  }
}
