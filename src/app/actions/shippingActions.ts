'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getShippingSettings, getShippingEnvStatus, isShiprocketConfigured, normalizePincodeList } from '@/lib/shipping/config';
import {
  assignAwbForShipment,
  cancelShipmentForOrder,
  createShipmentForOrder,
  generateBulkShippingDocs,
  generateInvoiceForShipment,
  generateLabelForShipment,
  generateManifestForShipment,
  getShippingRates,
  schedulePickupForShipment,
  trackOrderShipment,
  updateSelfDeliveryStatus,
} from '@/lib/shipping/service';
import { ensureInvoiceNumbers } from '@/lib/invoice/server';
import type { BulkShippingDocType, ParcelDimensions, ShippingSettings } from '@/lib/shipping/types';

async function assertAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profile?.role !== 'admin') throw new Error('Forbidden');

  return { user, supabase };
}

export async function getAdminShippingSettingsAction() {
  await assertAdmin();
  const settings = await getShippingSettings();
  return {
    success: true,
    settings,
    isConfigured: isShiprocketConfigured(),
    envStatus: getShippingEnvStatus(),
  };
}

const shippingSettingsSchema = z.object({
  is_enabled: z.boolean().optional(),
  dry_run_mode: z.boolean().optional(),
  pickup_location: z.string().trim().min(1).max(100).optional(),
  pickup_postcode: z.string().max(12).optional().nullable(),
  default_weight_kg: z.number().finite().positive().max(50).optional(),
  default_length_cm: z.number().finite().positive().max(300).optional(),
  default_breadth_cm: z.number().finite().positive().max(300).optional(),
  default_height_cm: z.number().finite().positive().max(300).optional(),
  self_fulfil_pincodes: z.array(z.string().max(12)).max(2000).optional(),
  self_fulfil_eta: z.string().trim().min(1).max(60).optional(),
});

export async function updateShippingSettingsAction(input: Partial<ShippingSettings>) {
  await assertAdmin();
  const parsed = shippingSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Invalid shipping settings.' };
  }

  const supabase = createAdminClient();
  const dataIn = parsed.data;

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (typeof dataIn.is_enabled === 'boolean') patch.is_enabled = dataIn.is_enabled;
  if (typeof dataIn.dry_run_mode === 'boolean') patch.dry_run_mode = dataIn.dry_run_mode;
  if (dataIn.pickup_location) patch.pickup_location = dataIn.pickup_location;
  if (typeof dataIn.pickup_postcode === 'string') {
    const pc = dataIn.pickup_postcode.replace(/\D/g, '').slice(0, 6);
    patch.pickup_postcode = pc.length === 6 ? pc : null;
  }
  if (dataIn.default_weight_kg !== undefined) patch.default_weight_kg = dataIn.default_weight_kg;
  if (dataIn.default_length_cm !== undefined) patch.default_length_cm = dataIn.default_length_cm;
  if (dataIn.default_breadth_cm !== undefined) patch.default_breadth_cm = dataIn.default_breadth_cm;
  if (dataIn.default_height_cm !== undefined) patch.default_height_cm = dataIn.default_height_cm;
  if (Array.isArray(dataIn.self_fulfil_pincodes)) {
    patch.self_fulfil_pincodes = normalizePincodeList(dataIn.self_fulfil_pincodes);
  }
  if (dataIn.self_fulfil_eta) patch.self_fulfil_eta = dataIn.self_fulfil_eta;

  const { data, error } = await supabase
    .from('shipping_settings')
    .upsert({ id: 'default', ...patch }, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    console.error('[Shipping] Failed to update settings:', error);
    return { success: false, error: 'Failed to save shipping settings.' };
  }
  revalidatePath('/admin/orders');
  return { success: true, settings: data as ShippingSettings };
}

export async function getOrderShipmentAction(orderId: string, forceSync = false) {
  await assertAdmin();
  return trackOrderShipment(orderId, { forceSync });
}

export async function getCourierRatesForOrderAction(input: {
  deliveryPostcode: string;
  cod?: boolean;
  weightKg?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
  declaredValue?: number;
}) {
  await assertAdmin();
  return getShippingRates(input);
}

export async function createShipmentAction(
  orderId: string,
  dimensions?: Partial<ParcelDimensions>,
  pickupLocation?: string
) {
  await assertAdmin();
  const result = await createShipmentForOrder(orderId, { dimensions, pickupLocation });
  revalidatePath('/admin/orders');
  revalidatePath(`/account/orders/${orderId}`);
  return result;
}

export async function assignAwbAction(
  orderId: string,
  shipmentId: string,
  courierId?: number | null
) {
  await assertAdmin();
  const result = await assignAwbForShipment(shipmentId, courierId);
  revalidatePath('/admin/orders');
  revalidatePath(`/account/orders/${orderId}`);
  return result;
}

export async function schedulePickupAction(orderId: string, shipmentId: string) {
  await assertAdmin();
  const result = await schedulePickupForShipment(shipmentId);
  revalidatePath('/admin/orders');
  revalidatePath(`/account/orders/${orderId}`);
  return result;
}

export async function generateLabelAction(shipmentId: string) {
  await assertAdmin();
  const result = await generateLabelForShipment(shipmentId);
  revalidatePath('/admin/orders');
  return result;
}

export async function generateInvoiceAction(shipmentId: string) {
  await assertAdmin();
  const result = await generateInvoiceForShipment(shipmentId);
  revalidatePath('/admin/orders');
  return result;
}

export async function generateManifestAction(shipmentId: string) {
  await assertAdmin();
  const result = await generateManifestForShipment(shipmentId);
  revalidatePath('/admin/orders');
  return result;
}

const bulkDocSchema = z.object({
  orderIds: z.array(z.string().uuid()).min(1).max(200),
  docType: z.enum(['label', 'invoice', 'manifest']),
});

export async function generateBulkShippingDocsAction(
  orderIds: string[],
  docType: BulkShippingDocType
) {
  await assertAdmin();
  const parsed = bulkDocSchema.safeParse({ orderIds, docType });
  if (!parsed.success) {
    return {
      success: false,
      docType,
      includedCount: 0,
      skippedCount: orderIds.length,
      includedOrderIds: [],
      error: parsed.error.issues[0]?.message || 'Invalid bulk document request.',
    };
  }
  const result = await generateBulkShippingDocs(parsed.data.orderIds, parsed.data.docType);
  revalidatePath('/admin/orders');
  return result;
}

const invoiceNumbersSchema = z.object({
  orderIds: z.array(z.string().uuid()).min(1).max(200),
});

export async function ensureInvoiceNumbersAction(orderIds: string[]) {
  await assertAdmin();
  const parsed = invoiceNumbersSchema.safeParse({ orderIds });
  if (!parsed.success) {
    return {
      success: false,
      invoices: {},
      error: parsed.error.issues[0]?.message || 'Invalid order IDs.',
    };
  }
  const invoices = await ensureInvoiceNumbers(parsed.data.orderIds);
  revalidatePath('/admin/orders');
  return { success: true, invoices };
}

export async function cancelShipmentAction(orderId: string, shipmentId: string) {
  await assertAdmin();
  const result = await cancelShipmentForOrder(shipmentId);
  revalidatePath('/admin/orders');
  revalidatePath(`/account/orders/${orderId}`);
  return result;
}

export async function updateSelfDeliveryAction(
  orderId: string,
  nextStatus: 'Out for Delivery' | 'Delivered' | 'Cancelled',
  note?: string | null
) {
  await assertAdmin();
  const result = await updateSelfDeliveryStatus(orderId, nextStatus, note);
  revalidatePath('/admin/orders');
  revalidatePath(`/account/orders/${orderId}`);
  return result;
}
