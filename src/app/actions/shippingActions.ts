'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getShippingSettings, getShippingEnvStatus, isShiprocketConfigured, normalizePincodeList } from '@/lib/shipping/config';
import {
  assignAwbForShipment,
  cancelShipmentForOrder,
  createShipmentForOrder,
  generateLabelForShipment,
  getShippingRates,
  schedulePickupForShipment,
  trackOrderShipment,
  updateSelfDeliveryStatus,
} from '@/lib/shipping/service';
import type { ParcelDimensions, ShippingSettings } from '@/lib/shipping/types';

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

export async function updateShippingSettingsAction(input: Partial<ShippingSettings>) {
  await assertAdmin();
  const supabase = createAdminClient();

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (typeof input.is_enabled === 'boolean') patch.is_enabled = input.is_enabled;
  if (typeof input.dry_run_mode === 'boolean') patch.dry_run_mode = input.dry_run_mode;
  if (typeof input.pickup_location === 'string' && input.pickup_location.trim()) {
    patch.pickup_location = input.pickup_location.trim().slice(0, 100);
  }
  if (typeof input.pickup_postcode === 'string') {
    const pc = input.pickup_postcode.replace(/\D/g, '').slice(0, 6);
    patch.pickup_postcode = pc.length === 6 ? pc : null;
  }
  if (typeof input.default_weight_kg === 'number' && input.default_weight_kg > 0) {
    patch.default_weight_kg = input.default_weight_kg;
  }
  if (typeof input.default_length_cm === 'number' && input.default_length_cm > 0) {
    patch.default_length_cm = input.default_length_cm;
  }
  if (typeof input.default_breadth_cm === 'number' && input.default_breadth_cm > 0) {
    patch.default_breadth_cm = input.default_breadth_cm;
  }
  if (typeof input.default_height_cm === 'number' && input.default_height_cm > 0) {
    patch.default_height_cm = input.default_height_cm;
  }
  if (Array.isArray(input.self_fulfil_pincodes)) {
    patch.self_fulfil_pincodes = normalizePincodeList(input.self_fulfil_pincodes);
  }
  if (typeof input.self_fulfil_eta === 'string' && input.self_fulfil_eta.trim()) {
    patch.self_fulfil_eta = input.self_fulfil_eta.trim().slice(0, 60);
  }

  const { data, error } = await supabase
    .from('shipping_settings')
    .upsert({ id: 'default', ...patch }, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) return { success: false, error: error.message };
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
