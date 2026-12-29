import { createPublicClient } from '@/lib/supabase/public';
import { createAdminClient } from '@/lib/supabase/admin';
import { DEFAULT_SUPPORT_NUMBER, normalizeIndianPhone } from './phone';

export interface WhatsAppSettings {
  id: string;
  is_enabled: boolean;
  dry_run_mode: boolean;
  api_sender_number: string | null;
  admin_alert_numbers: string[];
  abandoned_cart_delay_minutes: number;
  notify_order_confirmed: boolean;
  notify_order_shipped: boolean;
  notify_order_delivered: boolean;
  notify_order_cancelled: boolean;
  notify_payment_failed: boolean;
  notify_restock_alert: boolean;
  notify_abandoned_cart: boolean;
  notify_admin_new_order: boolean;
  notify_admin_new_contact: boolean;
  template_overrides: Record<string, string>;
  updated_at?: string;
}

export const DEFAULT_WHATSAPP_SETTINGS: WhatsAppSettings = {
  id: 'default',
  is_enabled: true,
  dry_run_mode: false,
  api_sender_number: null,
  admin_alert_numbers: [],
  abandoned_cart_delay_minutes: 60,
  notify_order_confirmed: true,
  notify_order_shipped: true,
  notify_order_delivered: true,
  notify_order_cancelled: true,
  notify_payment_failed: true,
  notify_restock_alert: true,
  notify_abandoned_cart: true,
  notify_admin_new_order: true,
  notify_admin_new_contact: true,
  template_overrides: {},
};

export function isMetaConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
      process.env.WHATSAPP_ACCESS_TOKEN?.trim()
  );
}

export function getMetaConfig() {
  return {
    apiVersion: process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '',
    appSecret: process.env.WHATSAPP_APP_SECRET?.trim() || '',
    verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || '',
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en',
  };
}

export function getEnvStatus() {
  return {
    WHATSAPP_PHONE_NUMBER_ID: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()),
    WHATSAPP_ACCESS_TOKEN: Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()),
    WHATSAPP_APP_SECRET: Boolean(process.env.WHATSAPP_APP_SECRET?.trim()),
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim()),
    WHATSAPP_SUPPORT_NUMBER: Boolean(process.env.WHATSAPP_SUPPORT_NUMBER?.trim()),
    WHATSAPP_ADMIN_ALERT_NUMBERS: Boolean(process.env.WHATSAPP_ADMIN_ALERT_NUMBERS?.trim()),
    CRON_SECRET: Boolean(process.env.CRON_SECRET?.trim()),
  };
}

export function getAppBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://beautylooksmumbai.com';
  return url.replace(/\/+$/, '');
}

/**
 * Public-safe click-to-chat number reader (safe for SSG/ISR pages).
 */
export async function getPublicWhatsAppSupportNumber(): Promise<string> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from('site_settings')
      .select('whatsapp_support_number')
      .eq('id', 'default')
      .maybeSingle();

    if (!error && data?.whatsapp_support_number) {
      const normalized = normalizeIndianPhone(data.whatsapp_support_number);
      if (normalized) return normalized;
    }
  } catch {
    // Column may not exist before migration 020 is applied; fall back gracefully.
  }

  return normalizeIndianPhone(process.env.WHATSAPP_SUPPORT_NUMBER) || DEFAULT_SUPPORT_NUMBER;
}

/**
 * Server-only reader for admin-restricted WhatsApp operational settings.
 */
export async function getWhatsAppSettings(): Promise<WhatsAppSettings> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('whatsapp_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_WHATSAPP_SETTINGS;
    }

    return {
      ...DEFAULT_WHATSAPP_SETTINGS,
      ...data,
      admin_alert_numbers: Array.isArray(data.admin_alert_numbers)
        ? data.admin_alert_numbers
        : [],
      template_overrides:
        data.template_overrides && typeof data.template_overrides === 'object'
          ? (data.template_overrides as Record<string, string>)
          : {},
    };
  } catch {
    return DEFAULT_WHATSAPP_SETTINGS;
  }
}

export function resolveAdminAlertNumbers(settings: WhatsAppSettings): string[] {
  const fromDb = settings.admin_alert_numbers || [];
  const fromEnv = (process.env.WHATSAPP_ADMIN_ALERT_NUMBERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const source = fromDb.length > 0 ? fromDb : fromEnv;
  const unique = new Set<string>();
  for (const raw of source) {
    const normalized = normalizeIndianPhone(raw);
    if (normalized) unique.add(normalized);
  }
  return Array.from(unique);
}
