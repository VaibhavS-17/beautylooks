import { createAdminClient } from '@/lib/supabase/admin';
import type { ShippingSettings } from './types';

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  id: 'default',
  provider: 'shiprocket',
  is_enabled: true,
  dry_run_mode: false,
  pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || 'Primary',
  pickup_postcode: process.env.SHIPROCKET_PICKUP_POSTCODE?.trim() || null,
  default_weight_kg: Number(process.env.SHIPROCKET_DEFAULT_WEIGHT_KG) || 0.5,
  default_length_cm: Number(process.env.SHIPROCKET_DEFAULT_LENGTH_CM) || 15,
  default_breadth_cm: Number(process.env.SHIPROCKET_DEFAULT_BREADTH_CM) || 10,
  default_height_cm: Number(process.env.SHIPROCKET_DEFAULT_HEIGHT_CM) || 8,
  self_fulfil_pincodes: [],
  self_fulfil_eta: '1-2 business days',
};

export function normalizePincodeList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    const clean = String(item ?? '').replace(/\D/g, '');
    if (/^\d{6}$/.test(clean)) unique.add(clean);
  }
  return Array.from(unique).sort();
}

export function isSelfFulfilPincode(
  pincode: string | null | undefined,
  settings: Pick<ShippingSettings, 'self_fulfil_pincodes'>
): boolean {
  const clean = (pincode || '').replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(clean)) return false;
  return settings.self_fulfil_pincodes.includes(clean);
}

export interface ShiprocketConfig {
  baseUrl: string;
  email: string;
  password: string;
  webhookSecret: string;
  pickupLocation: string;
  pickupPostcode: string;
}

export function getShiprocketConfig(): ShiprocketConfig {
  const rawBaseUrl =
    process.env.SHIPROCKET_BASE_URL?.trim() || 'https://apiv2.shiprocket.in/v1/external';
  return {
    baseUrl: rawBaseUrl.replace(/\/+$/, ''),
    email: process.env.SHIPROCKET_EMAIL?.trim() || '',
    password: process.env.SHIPROCKET_PASSWORD?.trim() || '',
    webhookSecret: process.env.SHIPROCKET_WEBHOOK_SECRET?.trim() || '',
    pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || 'Primary',
    pickupPostcode: process.env.SHIPROCKET_PICKUP_POSTCODE?.trim() || '',
  };
}

export function isShiprocketConfigured(): boolean {
  const cfg = getShiprocketConfig();
  return Boolean(cfg.email && cfg.password);
}

export function getShippingEnvStatus() {
  const cfg = getShiprocketConfig();
  return {
    SHIPROCKET_EMAIL: Boolean(cfg.email),
    SHIPROCKET_PASSWORD: Boolean(cfg.password),
    SHIPROCKET_BASE_URL: Boolean(process.env.SHIPROCKET_BASE_URL?.trim()),
    SHIPROCKET_PICKUP_LOCATION: Boolean(process.env.SHIPROCKET_PICKUP_LOCATION?.trim()),
    SHIPROCKET_PICKUP_POSTCODE: Boolean(cfg.pickupPostcode),
    SHIPROCKET_WEBHOOK_SECRET: Boolean(cfg.webhookSecret),
  };
}

/**
 * Server-only reader for admin-restricted shipping operational settings.
 * Falls back gracefully if migration 023 has not been applied yet.
 */
export async function getShippingSettings(): Promise<ShippingSettings> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('shipping_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_SHIPPING_SETTINGS;
    }

    return {
      ...DEFAULT_SHIPPING_SETTINGS,
      ...data,
      default_weight_kg: Number(data.default_weight_kg) || DEFAULT_SHIPPING_SETTINGS.default_weight_kg,
      default_length_cm: Number(data.default_length_cm) || DEFAULT_SHIPPING_SETTINGS.default_length_cm,
      default_breadth_cm: Number(data.default_breadth_cm) || DEFAULT_SHIPPING_SETTINGS.default_breadth_cm,
      default_height_cm: Number(data.default_height_cm) || DEFAULT_SHIPPING_SETTINGS.default_height_cm,
      pickup_postcode:
        data.pickup_postcode?.trim() ||
        process.env.SHIPROCKET_PICKUP_POSTCODE?.trim() ||
        null,
      pickup_location:
        data.pickup_location?.trim() ||
        process.env.SHIPROCKET_PICKUP_LOCATION?.trim() ||
        'Primary',
      self_fulfil_pincodes: normalizePincodeList(data.self_fulfil_pincodes),
      self_fulfil_eta:
        typeof data.self_fulfil_eta === 'string' && data.self_fulfil_eta.trim()
          ? data.self_fulfil_eta.trim()
          : DEFAULT_SHIPPING_SETTINGS.self_fulfil_eta,
    };
  } catch {
    return DEFAULT_SHIPPING_SETTINGS;
  }
}

export function shouldUseDryRun(settings: ShippingSettings): boolean {
  return settings.dry_run_mode || !isShiprocketConfigured();
}
