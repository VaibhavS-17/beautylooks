'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getEnvStatus,
  getPublicWhatsAppSupportNumber,
  getWhatsAppSettings,
  WhatsAppSettings,
} from '@/lib/whatsapp/config';
import { normalizeIndianPhone } from '@/lib/whatsapp/phone';
import {
  notifyAbandonedCartLead,
  notifyOrderConfirmed,
  notifyOrderStatusChange,
  sendRawTestMessage,
} from '@/lib/whatsapp/service';

async function verifyAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { verified: false as const, error: 'Please sign in again.' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return { verified: false as const, error: 'You need admin access for this action.' };
  }

  return { verified: true as const, userId: user.id };
}

export async function getWhatsAppDashboardData() {
  const auth = await verifyAdmin();
  if (!auth.verified) {
    return { error: auth.error };
  }

  const admin = createAdminClient();
  const [settings, supportNumber, logsRes, leadsRes] = await Promise.all([
    getWhatsAppSettings(),
    getPublicWhatsAppSupportNumber(),
    admin
      .from('whatsapp_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150),
    admin
      .from('abandoned_cart_leads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  return {
    settings,
    supportNumber,
    envStatus: getEnvStatus(),
    logs: logsRes.data || [],
    abandonedCarts: leadsRes.data || [],
  };
}

const settingsSchema = z.object({
  whatsapp_support_number: z.string().min(8).max(20),
  api_sender_number: z.string().max(20).optional().nullable(),
  admin_alert_numbers: z.array(z.string().max(20)).max(10),
  is_enabled: z.boolean(),
  dry_run_mode: z.boolean(),
  abandoned_cart_delay_minutes: z.coerce.number().int().min(15).max(1440),
  notify_order_confirmed: z.boolean(),
  notify_order_shipped: z.boolean(),
  notify_order_delivered: z.boolean(),
  notify_order_cancelled: z.boolean(),
  notify_payment_failed: z.boolean(),
  notify_restock_alert: z.boolean(),
  notify_abandoned_cart: z.boolean(),
  notify_admin_new_order: z.boolean(),
  notify_admin_new_contact: z.boolean(),
  template_overrides: z.record(z.string(), z.string().max(120)).optional(),
});

export async function updateWhatsAppSettings(payload: Partial<WhatsAppSettings> & { whatsapp_support_number: string }) {
  const auth = await verifyAdmin();
  if (!auth.verified) {
    return { error: auth.error };
  }

  const parsed = settingsSchema.safeParse(payload);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check your WhatsApp settings and try again.' };
  }

  const data = parsed.data;
  const normalizedSupport = normalizeIndianPhone(data.whatsapp_support_number);
  if (!normalizedSupport) {
    return { error: 'Please enter a valid public support WhatsApp number (e.g., 918879655807).' };
  }

  const normalizedSender = data.api_sender_number
    ? normalizeIndianPhone(data.api_sender_number)
    : null;
  if (data.api_sender_number && data.api_sender_number.trim() && !normalizedSender) {
    return { error: 'Please enter a valid sending WhatsApp number.' };
  }

  const normalizedAlerts: string[] = [];
  for (const raw of data.admin_alert_numbers) {
    if (!raw.trim()) continue;
    const norm = normalizeIndianPhone(raw);
    if (!norm) {
      return { error: `Invalid admin alert number: ${raw}` };
    }
    if (!normalizedAlerts.includes(norm)) normalizedAlerts.push(norm);
  }

  const cleanedOverrides: Record<string, string> = {};
  for (const [k, v] of Object.entries(data.template_overrides || {})) {
    const trimmed = v.trim();
    if (trimmed) cleanedOverrides[k] = trimmed;
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const [siteRes, waRes] = await Promise.all([
    admin
      .from('site_settings')
      .update({
        whatsapp_support_number: normalizedSupport,
        updated_at: nowIso,
      })
      .eq('id', 'default'),
    admin.from('whatsapp_settings').upsert({
      id: 'default',
      is_enabled: data.is_enabled,
      dry_run_mode: data.dry_run_mode,
      api_sender_number: normalizedSender,
      admin_alert_numbers: normalizedAlerts,
      abandoned_cart_delay_minutes: data.abandoned_cart_delay_minutes,
      notify_order_confirmed: data.notify_order_confirmed,
      notify_order_shipped: data.notify_order_shipped,
      notify_order_delivered: data.notify_order_delivered,
      notify_order_cancelled: data.notify_order_cancelled,
      notify_payment_failed: data.notify_payment_failed,
      notify_restock_alert: data.notify_restock_alert,
      notify_abandoned_cart: data.notify_abandoned_cart,
      notify_admin_new_order: data.notify_admin_new_order,
      notify_admin_new_contact: data.notify_admin_new_contact,
      template_overrides: cleanedOverrides,
      updated_at: nowIso,
    }),
  ]);

  if (siteRes.error || waRes.error) {
    console.error(
      '[WhatsApp] Settings update failed:',
      siteRes.error?.code || siteRes.error?.message || waRes.error?.code || waRes.error?.message
    );
    return { error: "Couldn't save WhatsApp settings right now. Please contact your developer if this keeps happening." };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/admin/whatsapp');
  revalidatePath('/admin/orders');
  return { success: true };
}

const resendSchema = z.object({
  orderId: z.string().uuid('Invalid order ID'),
  eventType: z.enum(['confirmed', 'shipped', 'delivered', 'cancelled', 'failed']),
});

export async function resendOrderWhatsApp(
  orderId: string,
  eventType: 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'failed'
) {
  const auth = await verifyAdmin();
  if (!auth.verified) {
    return { error: auth.error };
  }

  const parsed = resendSchema.safeParse({ orderId, eventType });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check the resend details and try again.' };
  }

  const res =
    parsed.data.eventType === 'confirmed'
      ? await notifyOrderConfirmed(parsed.data.orderId, { isManual: true })
      : await notifyOrderStatusChange(parsed.data.orderId, parsed.data.eventType, { isManual: true });

  revalidatePath('/admin/whatsapp');
  revalidatePath('/admin/orders');

  if (!res.success) {
    return { error: res.error || 'Failed to send WhatsApp notification.' };
  }

  return { success: true, status: res.status };
}

export async function sendManualAbandonedCartReminder(leadId: string) {
  const auth = await verifyAdmin();
  if (!auth.verified) {
    return { error: auth.error };
  }

  const idCheck = z.string().uuid('Invalid lead ID').safeParse(leadId);
  if (!idCheck.success) return { error: 'Could not find that reminder.' };

  const res = await notifyAbandonedCartLead(idCheck.data, { isManual: true });
  revalidatePath('/admin/whatsapp');

  if (!res.success) {
    return { error: res.error || 'Failed to send reminder.' };
  }

  return { success: true, status: res.status };
}

const testSendSchema = z.object({
  to: z.string().min(8).max(20),
  mode: z.enum(['hello_world', 'template', 'text']),
  templateName: z.string().max(120).optional(),
  templateParams: z.array(z.string().max(500)).optional(),
  text: z.string().max(1024).optional(),
});

export async function sendWhatsAppTestMessage(input: {
  to: string;
  mode: 'hello_world' | 'template' | 'text';
  templateName?: string;
  templateParams?: string[];
  text?: string;
}) {
  const auth = await verifyAdmin();
  if (!auth.verified) {
    return { error: auth.error };
  }

  const parsed = testSendSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check the phone number and message.' };
  }

  const res = await sendRawTestMessage(parsed.data);
  revalidatePath('/admin/whatsapp');

  if (!res.success) {
    return { error: res.error || "Couldn't send the test message.", status: res.status };
  }

  return { success: true, status: res.status, metaMessageId: res.metaMessageId };
}
