import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { canTransitionOrderStatus, type OrderStatus } from '@/lib/orderStatus';
// WhatsApp automation temporarily disabled — re-enable later
// import { notifyOrderStatusChange } from '@/lib/whatsapp/service';
import { sendOrderStatusEmail } from '@/lib/emailService';
import { normalizeGstRate, normalizeHsnCode } from '@/lib/invoice/gst';
import { getSellerGstSettings } from '@/lib/invoice/server';
import { getShippingSettings, isSelfFulfilPincode, shouldUseDryRun } from './config';
import { shiprocketClient, ShiprocketApiError } from './shiprocketClient';
import {
  isTerminalShipmentStatus,
  mapShipmentToOrderStatus,
  mapShiprocketStatus,
  shouldAdvanceShipmentStatus,
} from './statusMapper';
import type {
  BulkShippingDocResult,
  BulkShippingDocType,
  CourierOption,
  ParcelDimensions,
  ServiceabilityResult,
  ShipmentEventRecord,
  ShipmentRecord,
  ShipmentStatus,
  ShippingActionResult,
} from './types';

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = (fullName || 'Customer').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Customer', lastName: '.' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '.' };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

function normalizeTenDigitPhone(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

function formatShiprocketOrderDate(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 16).replace('T', ' ');
  // Format in IST (UTC+5:30) as YYYY-MM-DD HH:mm
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function buildTrackingUrl(awbCode?: string | null, providerUrl?: string | null): string | null {
  if (providerUrl && providerUrl.trim()) return providerUrl.trim();
  if (awbCode && awbCode.trim()) {
    return `https://shiprocket.co/tracking/${encodeURIComponent(awbCode.trim())}`;
  }
  return null;
}

function makeDedupeKey(parts: Array<string | number | null | undefined>): string {
  return crypto
    .createHash('sha256')
    .update(parts.map((p) => String(p ?? '')).join('|'))
    .digest('hex');
}

function parseCouriersFromResponse(data: any): CourierOption[] {
  const list: any[] = data?.data?.available_courier_companies || [];
  if (!Array.isArray(list)) return [];

  return list
    .map((c) => ({
      courierCompanyId: Number(c.courier_company_id),
      courierName: String(c.courier_name || 'Courier'),
      rate: Number(c.rate ?? c.freight_charge ?? 0),
      codCharges: Number(c.cod_charges ?? 0),
      estimatedDeliveryDays:
        c.estimated_delivery_days !== undefined && c.estimated_delivery_days !== null
          ? String(c.estimated_delivery_days)
          : null,
      etd: c.etd ? String(c.etd) : null,
      rating: c.rating !== undefined && c.rating !== null ? Number(c.rating) : null,
      isSurface: Number(c.is_surface) === 1 || String(c.mode || '').toLowerCase() === 'surface',
    }))
    .filter((c) => !Number.isNaN(c.courierCompanyId) && c.courierCompanyId > 0)
    .sort((a, b) => a.rate - b.rate);
}

async function recordShipmentEvent(params: {
  shipmentId: string;
  source: 'api' | 'webhook' | 'admin' | 'tracking_sync';
  status: string;
  providerStatus?: string | null;
  statusDescription?: string | null;
  location?: string | null;
  eventTimestamp?: string | null;
  dedupeKey?: string | null;
  rawEvent?: unknown;
}): Promise<void> {
  const supabase = createAdminClient();
  const payload = {
    shipment_id: params.shipmentId,
    source: params.source,
    status: params.status,
    provider_status: params.providerStatus ?? null,
    status_description: params.statusDescription ?? null,
    location: params.location ?? null,
    event_timestamp: params.eventTimestamp || new Date().toISOString(),
    dedupe_key: params.dedupeKey ?? null,
    raw_event: params.rawEvent ?? null,
  };

  if (params.dedupeKey) {
    await supabase
      .from('shipment_events')
      .upsert(payload, { onConflict: 'dedupe_key', ignoreDuplicates: true });
  } else {
    await supabase.from('shipment_events').insert(payload);
  }
}

/**
 * Mirrors shipment tracking metadata & status onto public.orders and triggers
 * shipped/delivered email notifications on status transitions.
 */
async function syncOrderFromShipment(params: {
  orderId: string;
  shipmentStatus: ShipmentStatus;
  courierName?: string | null;
  awbCode?: string | null;
  trackingUrl?: string | null;
  deliveredAt?: string | null;
}): Promise<void> {
  const supabase = createAdminClient();
  const { data: order } = await supabase
    .from('orders')
    .select('id, status, courier_name, tracking_number, tracking_url, shipped_at, delivered_at')
    .eq('id', params.orderId)
    .maybeSingle();

  if (!order) return;

  const currentOrderStatus = order.status as OrderStatus;
  const targetOrderStatus = mapShipmentToOrderStatus(params.shipmentStatus);
  const nowIso = new Date().toISOString();

  const updateFields: Record<string, unknown> = {
    updated_at: nowIso,
  };

  if (params.courierName) updateFields.courier_name = params.courierName;
  if (params.awbCode) updateFields.tracking_number = params.awbCode;
  if (params.trackingUrl) updateFields.tracking_url = params.trackingUrl;

  let transitionedTo: 'shipped' | 'delivered' | null = null;

  if (targetOrderStatus && targetOrderStatus !== currentOrderStatus) {
    if (canTransitionOrderStatus(currentOrderStatus, targetOrderStatus)) {
      updateFields.status = targetOrderStatus;
      transitionedTo = targetOrderStatus;
      if (targetOrderStatus === 'shipped' && !order.shipped_at) {
        updateFields.shipped_at = nowIso;
      }
      if (targetOrderStatus === 'delivered' && !order.delivered_at) {
        updateFields.delivered_at = params.deliveredAt || nowIso;
      }
    } else if (
      targetOrderStatus === 'delivered' &&
      currentOrderStatus === 'confirmed'
    ) {
      // Handle rare courier webhook jump straight to delivered before pickup scan
      updateFields.status = 'delivered';
      if (!order.shipped_at) updateFields.shipped_at = nowIso;
      if (!order.delivered_at) updateFields.delivered_at = params.deliveredAt || nowIso;
      transitionedTo = 'delivered';
    }
  }

  let didTransition = false;
  if (transitionedTo) {
    const { data: updatedRow } = await supabase
      .from('orders')
      .update(updateFields)
      .eq('id', order.id)
      .eq('status', currentOrderStatus)
      .select('id')
      .maybeSingle();

    didTransition = Boolean(updatedRow);
  } else {
    await supabase.from('orders').update(updateFields).eq('id', order.id);
  }

  if (didTransition && (transitionedTo === 'shipped' || transitionedTo === 'delivered')) {
    await sendOrderStatusEmail(order.id, transitionedTo, {
      courierName: params.courierName || order.courier_name,
      trackingNumber: params.awbCode || order.tracking_number,
      trackingUrl: params.trackingUrl || order.tracking_url,
    }).catch((err) => {
      console.error('[Shipping] Email status notification error:', err instanceof Error ? err.message : err);
    });
    // WhatsApp automation temporarily disabled — re-enable later
    // await notifyOrderStatusChange(order.id, transitionedTo, {
    //   courierName: params.courierName || order.courier_name,
    //   trackingNumber: params.awbCode || order.tracking_number,
    //   trackingUrl: params.trackingUrl || order.tracking_url,
    // }).catch((err) => {
    //   console.error('[Shipping] WhatsApp status notification error:', err instanceof Error ? err.message : err);
    // });
  }
}

export async function checkServiceability(input: {
  deliveryPostcode: string;
  cod?: boolean;
  weightKg?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
  declaredValue?: number;
  includeAllCouriers?: boolean;
}): Promise<ServiceabilityResult> {
  const deliveryPostcode = (input.deliveryPostcode || '').replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(deliveryPostcode)) {
    return {
      success: false,
      serviceable: false,
      deliveryPostcode,
      estimatedDeliveryDays: null,
      etd: null,
      cheapestRate: null,
      courierCount: 0,
      couriers: [],
      error: 'Please enter a valid 6-digit Indian pincode.',
    };
  }

  const settings = await getShippingSettings();
  if (!settings.is_enabled) {
    return {
      success: false,
      serviceable: false,
      deliveryPostcode,
      estimatedDeliveryDays: null,
      etd: null,
      cheapestRate: null,
      courierCount: 0,
      couriers: [],
      error: 'Delivery checks are currently turned off.',
    };
  }

  // Exact Mumbai self-delivery allowlist: skip Shiprocket completely
  if (isSelfFulfilPincode(deliveryPostcode, settings)) {
    return {
      success: true,
      serviceable: true,
      deliveryPostcode,
      fulfilmentMode: 'self',
      isDryRun: false,
      estimatedDeliveryDays: settings.self_fulfil_eta,
      etd: settings.self_fulfil_eta,
      cheapestRate: null,
      courierCount: 0,
      couriers: [],
      message: 'Direct Mumbai delivery by Beauty Looks',
    };
  }

  const weight = input.weightKg && input.weightKg > 0 ? input.weightKg : settings.default_weight_kg;
  const length = input.lengthCm && input.lengthCm > 0 ? input.lengthCm : settings.default_length_cm;
  const breadth = input.breadthCm && input.breadthCm > 0 ? input.breadthCm : settings.default_breadth_cm;
  const height = input.heightCm && input.heightCm > 0 ? input.heightCm : settings.default_height_cm;

  if (shouldUseDryRun(settings)) {
    const isMumbaiZone = deliveryPostcode.startsWith('400') || deliveryPostcode.startsWith('401');
    const estDays = isMumbaiZone ? '2-4' : '4-6';
    const dryCouriers: CourierOption[] = input.includeAllCouriers
      ? [
          {
            courierCompanyId: 9001,
            courierName: 'Dry-Run Express Air',
            rate: isMumbaiZone ? 49 : 79,
            codCharges: 0,
            estimatedDeliveryDays: estDays,
            etd: `${estDays} business days`,
            rating: 4.6,
            isSurface: false,
          },
          {
            courierCompanyId: 9002,
            courierName: 'Dry-Run Standard Surface',
            rate: isMumbaiZone ? 39 : 59,
            codCharges: 0,
            estimatedDeliveryDays: isMumbaiZone ? '3-5' : '5-7',
            etd: `${isMumbaiZone ? '3-5' : '5-7'} business days`,
            rating: 4.3,
            isSurface: true,
          },
        ]
      : [];

    return {
      success: true,
      serviceable: true,
      deliveryPostcode,
      fulfilmentMode: 'shiprocket',
      isDryRun: true,
      estimatedDeliveryDays: estDays,
      etd: `${estDays} business days (estimated)`,
      cheapestRate: input.includeAllCouriers ? (dryCouriers[0]?.rate ?? null) : null,
      courierCount: dryCouriers.length || 2,
      couriers: dryCouriers,
      message: 'Estimated delivery dates shown in preview mode.',
    };
  }

  const pickupPostcode = settings.pickup_postcode?.replace(/\D/g, '') || '';
  if (!/^\d{6}$/.test(pickupPostcode)) {
    return {
      success: false,
      serviceable: false,
      deliveryPostcode,
      estimatedDeliveryDays: null,
      etd: null,
      cheapestRate: null,
      courierCount: 0,
      couriers: [],
      error: 'Pickup pincode is missing in store settings. Please contact your developer.',
    };
  }

  try {
    const res = await shiprocketClient.checkServiceability({
      pickupPostcode,
      deliveryPostcode,
      cod: input.cod ? 1 : 0,
      weight,
      length,
      breadth,
      height,
      declaredValue: input.declaredValue,
    });

    const couriers = parseCouriersFromResponse(res);
    if (couriers.length === 0) {
      return {
        success: true,
        serviceable: false,
        deliveryPostcode,
        estimatedDeliveryDays: null,
        etd: null,
        cheapestRate: null,
        courierCount: 0,
        couriers: [],
        message: 'Sorry, delivery is currently unavailable for this pincode.',
      };
    }

    const cheapest = couriers[0];
    const fastest = [...couriers]
      .filter((c) => c.estimatedDeliveryDays && !Number.isNaN(Number(c.estimatedDeliveryDays)))
      .sort((a, b) => Number(a.estimatedDeliveryDays) - Number(b.estimatedDeliveryDays))[0];

    return {
      success: true,
      serviceable: true,
      deliveryPostcode,
      fulfilmentMode: 'shiprocket',
      estimatedDeliveryDays: fastest?.estimatedDeliveryDays ?? cheapest.estimatedDeliveryDays,
      etd: fastest?.etd ?? cheapest.etd,
      cheapestRate: input.includeAllCouriers ? cheapest.rate : null,
      courierCount: couriers.length,
      couriers: input.includeAllCouriers ? couriers : [],
    };
  } catch (err) {
    const msg = err instanceof ShiprocketApiError ? err.message : 'Unable to check delivery serviceability right now.';
    console.error('[Shiprocket] Serviceability error:', msg);
    return {
      success: false,
      serviceable: false,
      deliveryPostcode,
      estimatedDeliveryDays: null,
      etd: null,
      cheapestRate: null,
      courierCount: 0,
      couriers: [],
      error: msg,
    };
  }
}

export async function getShippingRates(input: {
  deliveryPostcode: string;
  cod?: boolean;
  weightKg?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
  declaredValue?: number;
}): Promise<ServiceabilityResult> {
  return checkServiceability({ ...input, includeAllCouriers: true });
}

export async function createShipmentForOrder(
  orderId: string,
  options?: {
    dimensions?: Partial<ParcelDimensions>;
    isCod?: boolean;
    codAmount?: number;
    pickupLocation?: string;
  }
): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const settings = await getShippingSettings();
  const isDryRun = shouldUseDryRun(settings);

  // 1. Idempotency check: return existing non-cancelled shipment if present
  const { data: existingShipment } = await supabase
    .from('shipments')
    .select('*')
    .eq('order_id', orderId)
    .neq('shipment_status', 'Cancelled')
    .maybeSingle();

  if (existingShipment) {
    return {
      success: true,
      data: existingShipment as ShipmentRecord,
      isDryRun: existingShipment.is_dry_run,
      message: 'Active shipment already exists for this order.',
    };
  }

  // 2. Load order & items from Supabase (source of truth)
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select(
      `
      id,
      status,
      total_amount,
      shipping_address,
      razorpay_payment_id,
      created_at,
      order_items (
        id,
        product_id,
        quantity,
        unit_price,
        products (
          id,
          name,
          slug,
          hsn_code,
          gst_rate
        )
      )
    `
    )
    .eq('id', orderId)
    .maybeSingle();

  if (orderError || !order) {
    return { success: false, error: 'Order not found.' };
  }

  const isCod = Boolean(options?.isCod);
  if (!isCod && !['confirmed', 'shipped'].includes(order.status)) {
    return {
      success: false,
      error: `Cannot create prepaid shipment for order in "${order.status}" status. Confirm payment first.`,
    };
  }

  if (order.status === 'cancelled' || order.status === 'failed') {
    return {
      success: false,
      error: `Cannot create shipment for a ${order.status} order.`,
    };
  }

  const addr = (order.shipping_address || {}) as Record<string, any>;
  const fullName = String(addr.fullName || addr.full_name || 'Customer').trim();
  const { firstName, lastName } = splitFullName(fullName);
  const phone = normalizeTenDigitPhone(addr.phone);
  const email = String(addr.email || 'orders@beautylooksmumbai.in').trim();
  const line1 = String(addr.addressLine1 || addr.line1 || '').trim();
  const line2 = String(addr.addressLine2 || addr.line2 || '').trim();
  const city = String(addr.city || '').trim();
  const state = String(addr.state || '').trim();
  const pincode = String(addr.pincode || '').replace(/\D/g, '').slice(0, 6);

  if (!line1 || !city || !state || !/^\d{6}$/.test(pincode) || phone.length !== 10) {
    return {
      success: false,
      error: 'Order shipping address is incomplete (requires address line 1, city, state, 6-digit pincode, and 10-digit phone).',
    };
  }

  const weightKg = Number(options?.dimensions?.weightKg || settings.default_weight_kg);
  const lengthCm = Number(options?.dimensions?.lengthCm || settings.default_length_cm);
  const breadthCm = Number(options?.dimensions?.breadthCm || settings.default_breadth_cm);
  const heightCm = Number(options?.dimensions?.heightCm || settings.default_height_cm);
  const pickupLocation = options?.pickupLocation?.trim() || settings.pickup_location || 'Primary';

  const rawItems: any[] = Array.isArray(order.order_items) ? order.order_items : [];
  if (rawItems.length === 0) {
    return { success: false, error: 'Order has no line items.' };
  }

  const sellerGst = await getSellerGstSettings();
  const orderItemsPayload = rawItems.map((item, idx) => {
    const prod = Array.isArray(item.products) ? item.products[0] : item.products;
    const units = Math.max(1, Number(item.quantity) || 1);
    const sellingPrice = Number(item.unit_price) || 0;
    const skuSource = prod?.slug || prod?.id || item.product_id || `ITEM-${idx + 1}`;
    const hsn = normalizeHsnCode(prod?.hsn_code, sellerGst.defaultHsnCode);
    const tax = normalizeGstRate(prod?.gst_rate, sellerGst.defaultGstRate);
    return {
      name: String(prod?.name || 'Beauty Looks Product').slice(0, 100),
      sku: String(skuSource).slice(0, 50),
      units,
      selling_price: sellingPrice,
      tax,
      hsn,
    };
  });

  const itemsSubTotal = orderItemsPayload.reduce(
    (sum, item) => sum + item.selling_price * item.units,
    0
  );
  const codAmount = isCod ? Number(options?.codAmount ?? order.total_amount) : 0;
  if (isCod && codAmount <= 0) {
    return { success: false, error: 'Invalid COD amount.' };
  }

  // Unique channel_order_id per creation attempt while allowing re-ship after cancel
  const { count: priorCount } = await supabase
    .from('shipments')
    .select('id', { count: 'exact', head: true })
    .eq('order_id', order.id);
  const suffix = priorCount && priorCount > 0 ? `-R${priorCount + 1}` : '';
  const channelOrderId = `BL-${order.id.slice(0, 12).toUpperCase()}${suffix}`;

  // 3. Dry-run fallback when credentials aren't configured or dry_run_mode is enabled
  if (isDryRun) {
    const fakeId = Math.floor(10000000 + Math.random() * 89999999);
    const fakeShipmentId = fakeId + 1;
    const { data: inserted, error: insertErr } = await supabase
      .from('shipments')
      .insert({
        order_id: order.id,
        provider: 'shiprocket',
        channel_order_id: channelOrderId,
        shiprocket_order_id: fakeId,
        shiprocket_shipment_id: fakeShipmentId,
        shipment_status: 'Created',
        weight_kg: weightKg,
        length_cm: lengthCm,
        breadth_cm: breadthCm,
        height_cm: heightCm,
        is_cod: isCod,
        cod_amount: codAmount,
        is_dry_run: true,
        raw_create_response: { dry_run: true, channel_order_id: channelOrderId },
      })
      .select('*')
      .single();

    if (insertErr) {
      console.error('[Shipping] Failed to insert dry-run shipment:', insertErr.message);
      return { success: false, error: "Could not save this shipment right now. Please try again." };
    }

    await recordShipmentEvent({
      shipmentId: inserted.id,
      source: 'admin',
      status: 'Created',
      providerStatus: 'DRY_RUN_CREATED',
      statusDescription: 'Shipment created in test mode (not sent to courier yet).',
      dedupeKey: makeDedupeKey([inserted.id, 'dry_run_created']),
    });

    return {
      success: true,
      data: inserted as ShipmentRecord,
      isDryRun: true,
      message: 'Shipment created (test mode).',
    };
  }

  // 4. Call Shiprocket /orders/create/adhoc
  try {
    const response = await shiprocketClient.createAdhocOrder({
      order_id: channelOrderId,
      order_date: formatShiprocketOrderDate(order.created_at),
      pickup_location: pickupLocation,
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: line1,
      billing_address_2: line2 || undefined,
      billing_city: city,
      billing_pincode: pincode,
      billing_state: state,
      billing_country: 'India',
      billing_email: email,
      billing_phone: phone,
      shipping_is_billing: true,
      order_items: orderItemsPayload,
      payment_method: isCod ? 'COD' : 'Prepaid',
      sub_total: itemsSubTotal > 0 ? itemsSubTotal : Number(order.total_amount),
      length: lengthCm,
      breadth: breadthCm,
      height: heightCm,
      weight: weightKg,
    });

    const srOrderId = response?.order_id ? Number(response.order_id) : null;
    const srShipmentId = response?.shipment_id ? Number(response.shipment_id) : null;
    if (!srOrderId || !srShipmentId) {
      return {
        success: false,
        error:
          typeof response?.message === 'string'
            ? response.message
            : 'Shiprocket did not return order_id and shipment_id.',
      };
    }

    const mappedStatus = mapShiprocketStatus(response?.status, response?.status_code);
    const initialStatus: ShipmentStatus = mappedStatus === 'Pending' ? 'Created' : mappedStatus;

    const { data: inserted, error: insertErr } = await supabase
      .from('shipments')
      .insert({
        order_id: order.id,
        provider: 'shiprocket',
        channel_order_id: channelOrderId,
        shiprocket_order_id: srOrderId,
        shiprocket_shipment_id: srShipmentId,
        shipment_status: initialStatus,
        weight_kg: weightKg,
        length_cm: lengthCm,
        breadth_cm: breadthCm,
        height_cm: heightCm,
        is_cod: isCod,
        cod_amount: codAmount,
        is_dry_run: false,
        raw_create_response: response,
      })
      .select('*')
      .single();

    if (insertErr) {
      console.error('[Shiprocket] Created remotely but failed to save shipment row:', srOrderId, srShipmentId, insertErr.message);
      return {
        success: false,
        error: `Shipment was booked with the courier (ref ${srShipmentId}), but couldn't be saved here. Please refresh or contact support.`,
      };
    }

    await recordShipmentEvent({
      shipmentId: inserted.id,
      source: 'api',
      status: initialStatus,
      providerStatus: response?.status ? String(response.status) : 'NEW',
      statusDescription: `Shiprocket order #${srOrderId} / shipment #${srShipmentId} created.`,
      dedupeKey: makeDedupeKey([inserted.id, 'created', srShipmentId]),
      rawEvent: response,
    });

    return {
      success: true,
      data: inserted as ShipmentRecord,
      isDryRun: false,
      message: 'Shiprocket shipment created.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create Shiprocket shipment.';
    console.error('[Shiprocket] createShipmentForOrder failed for order', orderId, ':', msg);
    return { success: false, error: msg };
  }
}

export async function assignAwbForShipment(
  shipmentId: string,
  courierId?: number | null
): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const { data: shipment, error } = await supabase
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .maybeSingle();

  if (error || !shipment) {
    return { success: false, error: 'Shipment not found.' };
  }
  if (shipment.shipment_status === 'Cancelled') {
    return { success: false, error: 'Cannot assign AWB to a cancelled shipment.' };
  }
  if (shipment.awb_code) {
    return {
      success: true,
      data: shipment as ShipmentRecord,
      isDryRun: shipment.is_dry_run,
      message: 'AWB is already assigned for this shipment.',
    };
  }
  if (!shipment.shiprocket_shipment_id) {
    return { success: false, error: 'Please create a courier shipment first.' };
  }

  if (shipment.is_dry_run) {
    const fakeAwb = `DR${String(shipment.shiprocket_shipment_id).slice(-8)}BL`;
    const courierName = courierId === 9002 ? 'Dry-Run Standard Surface' : 'Dry-Run Express Air';
    const trackingUrl = buildTrackingUrl(fakeAwb);

    const { data: updated } = await supabase
      .from('shipments')
      .update({
        awb_code: fakeAwb,
        courier_name: courierName,
        courier_id: courierId || 9001,
        tracking_url: trackingUrl,
        shipment_status: 'AWB Generated',
        last_error: null,
        raw_awb_response: { dry_run: true, awb_code: fakeAwb, courier_name: courierName },
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipment.id)
      .select('*')
      .single();

    await recordShipmentEvent({
      shipmentId: shipment.id,
      source: 'admin',
      status: 'AWB Generated',
      providerStatus: 'DRY_RUN_AWB',
      statusDescription: `AWB ${fakeAwb} assigned (${courierName}) [dry-run].`,
      dedupeKey: makeDedupeKey([shipment.id, 'awb', fakeAwb]),
    });

    await syncOrderFromShipment({
      orderId: shipment.order_id,
      shipmentStatus: 'AWB Generated',
      courierName,
      awbCode: fakeAwb,
      trackingUrl,
    });

    return {
      success: true,
      data: updated as ShipmentRecord,
      isDryRun: true,
      message: 'Courier assigned (test mode).',
    };
  }

  try {
    const payload: { shipment_id: number; courier_id?: number } = {
      shipment_id: Number(shipment.shiprocket_shipment_id),
    };
    if (courierId && Number(courierId) > 0) {
      payload.courier_id = Number(courierId);
    }

    const response = await shiprocketClient.assignAwb(payload);
    const awbData = response?.response?.data || response?.data || {};
    const awbCode = awbData?.awb_code ? String(awbData.awb_code).trim() : '';

    if (!awbCode) {
      const msg =
        response?.message ||
        awbData?.awb_assign_error ||
        'Shiprocket did not assign an AWB number.';
      await supabase
        .from('shipments')
        .update({ last_error: msg, updated_at: new Date().toISOString() })
        .eq('id', shipment.id);
      return { success: false, error: String(msg) };
    }

    const courierName = awbData?.courier_name ? String(awbData.courier_name) : null;
    const assignedCourierId = awbData?.courier_company_id
      ? Number(awbData.courier_company_id)
      : courierId || null;
    const trackingUrl = buildTrackingUrl(awbCode);

    const { data: updated, error: updateErr } = await supabase
      .from('shipments')
      .update({
        awb_code: awbCode,
        courier_name: courierName,
        courier_id: assignedCourierId,
        tracking_url: trackingUrl,
        shipment_status: 'AWB Generated',
        last_error: null,
        raw_awb_response: response,
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipment.id)
      .select('*')
      .single();

    if (updateErr) {
      console.error('[Shipping] Failed to save assigned AWB:', updateErr.message);
      return { success: false, error: "Courier was assigned, but we couldn't save the details here. Please refresh." };
    }

    await recordShipmentEvent({
      shipmentId: shipment.id,
      source: 'api',
      status: 'AWB Generated',
      providerStatus: 'AWB_ASSIGNED',
      statusDescription: `AWB ${awbCode} assigned${courierName ? ` via ${courierName}` : ''}.`,
      dedupeKey: makeDedupeKey([shipment.id, 'awb', awbCode]),
      rawEvent: response,
    });

    await syncOrderFromShipment({
      orderId: shipment.order_id,
      shipmentStatus: 'AWB Generated',
      courierName,
      awbCode,
      trackingUrl,
    });

    return {
      success: true,
      data: updated as ShipmentRecord,
      isDryRun: false,
      message: `AWB ${awbCode} assigned successfully.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to assign AWB.';
    await supabase
      .from('shipments')
      .update({ last_error: msg, updated_at: new Date().toISOString() })
      .eq('id', shipment.id);
    return { success: false, error: msg };
  }
}

export async function schedulePickupForShipment(shipmentId: string): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const { data: shipment, error } = await supabase
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .maybeSingle();

  if (error || !shipment) return { success: false, error: 'Shipment not found.' };
  if (!shipment.awb_code) {
    return { success: false, error: 'Generate an AWB before scheduling courier pickup.' };
  }
  if (shipment.shipment_status === 'Cancelled') {
    return { success: false, error: 'Cannot schedule pickup for a cancelled shipment.' };
  }
  if (shipment.pickup_status === 'scheduled' && shipment.shipment_status === 'Pickup Scheduled') {
    return {
      success: true,
      data: shipment as ShipmentRecord,
      isDryRun: shipment.is_dry_run,
      message: 'Pickup is already scheduled for this shipment.',
    };
  }

  if (shipment.is_dry_run) {
    const scheduledDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data: updated } = await supabase
      .from('shipments')
      .update({
        pickup_status: 'scheduled',
        pickup_scheduled_date: scheduledDate,
        shipment_status: 'Pickup Scheduled',
        last_error: null,
        raw_pickup_response: { dry_run: true, pickup_scheduled_date: scheduledDate },
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipment.id)
      .select('*')
      .single();

    await recordShipmentEvent({
      shipmentId: shipment.id,
      source: 'admin',
      status: 'Pickup Scheduled',
      providerStatus: 'DRY_RUN_PICKUP',
      statusDescription: `Courier pickup scheduled for ${scheduledDate} [dry-run].`,
      dedupeKey: makeDedupeKey([shipment.id, 'pickup', scheduledDate]),
    });

    return {
      success: true,
      data: updated as ShipmentRecord,
      isDryRun: true,
      message: 'Pickup scheduled (test mode).',
    };
  }

  try {
    const response = await shiprocketClient.generatePickup([Number(shipment.shiprocket_shipment_id)]);
    const pickupOk = response?.pickup_status === 1 || response?.response?.pickup_scheduled_date;
    const scheduledDate = response?.response?.pickup_scheduled_date
      ? String(response.response.pickup_scheduled_date)
      : null;

    if (!pickupOk && response?.pickup_status === 0) {
      const msg = response?.message || response?.response?.data || 'Pickup scheduling rejected by Shiprocket.';
      await supabase
        .from('shipments')
        .update({ last_error: String(msg), updated_at: new Date().toISOString() })
        .eq('id', shipment.id);
      return { success: false, error: String(msg) };
    }

    const nextStatus = shouldAdvanceShipmentStatus(shipment.shipment_status, 'Pickup Scheduled')
      ? 'Pickup Scheduled'
      : shipment.shipment_status;

    const { data: updated } = await supabase
      .from('shipments')
      .update({
        pickup_status: 'scheduled',
        pickup_scheduled_date: scheduledDate,
        shipment_status: nextStatus,
        last_error: null,
        raw_pickup_response: response,
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipment.id)
      .select('*')
      .single();

    await recordShipmentEvent({
      shipmentId: shipment.id,
      source: 'api',
      status: nextStatus,
      providerStatus: 'PICKUP_SCHEDULED',
      statusDescription: scheduledDate
        ? `Courier pickup scheduled for ${scheduledDate}.`
        : 'Courier pickup scheduled.',
      dedupeKey: makeDedupeKey([shipment.id, 'pickup', scheduledDate || 'ok']),
      rawEvent: response,
    });

    return {
      success: true,
      data: updated as ShipmentRecord,
      isDryRun: false,
      message: 'Courier pickup scheduled.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to schedule pickup.';
    await supabase
      .from('shipments')
      .update({ last_error: msg, updated_at: new Date().toISOString() })
      .eq('id', shipment.id);
    return { success: false, error: msg };
  }
}

export async function generateLabelForShipment(shipmentId: string): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const { data: shipment, error } = await supabase
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .maybeSingle();

  if (error || !shipment) return { success: false, error: 'Shipment not found.' };
  if (!shipment.shiprocket_shipment_id) {
    return { success: false, error: 'Please create a courier shipment first.' };
  }

  if (shipment.is_dry_run) {
    return {
      success: false,
      isDryRun: true,
      error: 'Shipping labels are only generated for live Shiprocket shipments.',
    };
  }

  try {
    const response = await shiprocketClient.generateLabel([Number(shipment.shiprocket_shipment_id)]);
    const labelUrl = response?.label_url ? String(response.label_url) : '';
    if (!labelUrl) {
      return {
        success: false,
        error: response?.message || 'Shiprocket did not return a label URL.',
      };
    }

    const { data: updated } = await supabase
      .from('shipments')
      .update({
        label_url: labelUrl,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipment.id)
      .select('*')
      .single();

    await recordShipmentEvent({
      shipmentId: shipment.id,
      source: 'api',
      status: shipment.shipment_status,
      providerStatus: 'LABEL_GENERATED',
      statusDescription: 'Shipping label generated.',
      dedupeKey: makeDedupeKey([shipment.id, 'label', labelUrl]),
    });

    return {
      success: true,
      data: updated as ShipmentRecord,
      message: 'Shipping label ready.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate shipping label.';
    return { success: false, error: msg };
  }
}

export async function generateInvoiceForShipment(shipmentId: string): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const { data: shipment, error } = await supabase
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .maybeSingle();

  if (error || !shipment) return { success: false, error: 'Shipment not found.' };
  if (shipment.provider !== 'shiprocket') {
    return { success: false, error: 'Shiprocket invoice is only available for Shiprocket shipments.' };
  }
  if (!shipment.shiprocket_order_id) {
    return { success: false, error: 'Missing Shiprocket order ID.' };
  }
  if (shipment.is_dry_run) {
    return {
      success: false,
      isDryRun: true,
      error: 'Shiprocket invoice PDFs are only generated for live Shiprocket shipments.',
    };
  }

  try {
    const response = await shiprocketClient.generateInvoice([Number(shipment.shiprocket_order_id)]);
    const invoiceUrl = response?.invoice_url ? String(response.invoice_url).trim() : '';
    if (!invoiceUrl) {
      return {
        success: false,
        error: response?.message || 'Shiprocket did not return an invoice URL.',
      };
    }

    const { data: updated } = await supabase
      .from('shipments')
      .update({
        invoice_url: invoiceUrl,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipment.id)
      .select('*')
      .single();

    await recordShipmentEvent({
      shipmentId: shipment.id,
      source: 'api',
      status: shipment.shipment_status,
      providerStatus: 'INVOICE_GENERATED',
      statusDescription: 'Shiprocket invoice PDF generated.',
      dedupeKey: makeDedupeKey([shipment.id, 'invoice', invoiceUrl]),
    });

    return {
      success: true,
      data: updated as ShipmentRecord,
      message: 'Shiprocket invoice ready.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate Shiprocket invoice.';
    return { success: false, error: msg };
  }
}

async function fetchManifestUrlWithFallback(
  shipmentIds: number[],
  orderIds: number[]
): Promise<{ manifestUrl: string; errorMessage?: string }> {
  let lastError: string | undefined;

  try {
    const genRes = await shiprocketClient.generateManifest(shipmentIds);
    const url = genRes?.manifest_url ? String(genRes.manifest_url).trim() : '';
    if (url) return { manifestUrl: url };

    const apiErrors = Array.isArray(genRes?.error) ? genRes.error.filter(Boolean).join('; ') : '';
    lastError = genRes?.message || apiErrors || 'Manifest URL not returned by generate endpoint.';
  } catch (err) {
    lastError = err instanceof Error ? err.message : 'Manifest generate request failed.';
  }

  // Fallback to /manifests/print when manifest was already generated on Shiprocket
  if (orderIds.length > 0) {
    try {
      const printRes = await shiprocketClient.printManifest(orderIds);
      const printUrl = printRes?.manifest_url ? String(printRes.manifest_url).trim() : '';
      if (printUrl) return { manifestUrl: printUrl };
      if (printRes?.message) lastError = String(printRes.message);
    } catch (printErr) {
      if (!lastError && printErr instanceof Error) {
        lastError = printErr.message;
      }
    }
  }

  return { manifestUrl: '', errorMessage: lastError };
}

export async function generateManifestForShipment(shipmentId: string): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const { data: shipment, error } = await supabase
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .maybeSingle();

  if (error || !shipment) return { success: false, error: 'Shipment not found.' };
  if (shipment.provider !== 'shiprocket') {
    return { success: false, error: 'Shiprocket manifest is only available for Shiprocket shipments.' };
  }
  if (!shipment.awb_code) {
    return { success: false, error: 'Assign an AWB before generating a manifest.' };
  }
  if (shipment.pickup_status !== 'scheduled') {
    return { success: false, error: 'Schedule courier pickup before generating a manifest.' };
  }
  if (!shipment.shiprocket_shipment_id) {
    return { success: false, error: 'Please create a courier shipment first.' };
  }
  if (shipment.is_dry_run) {
    return {
      success: false,
      isDryRun: true,
      error: 'Shiprocket manifests are only generated for live Shiprocket shipments.',
    };
  }

  const orderIds = shipment.shiprocket_order_id ? [Number(shipment.shiprocket_order_id)] : [];
  const { manifestUrl, errorMessage } = await fetchManifestUrlWithFallback(
    [Number(shipment.shiprocket_shipment_id)],
    orderIds
  );

  if (!manifestUrl) {
    return {
      success: false,
      error: errorMessage || 'Shiprocket did not return a manifest URL.',
    };
  }

  const { data: updated } = await supabase
    .from('shipments')
    .update({
      manifest_url: manifestUrl,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', shipment.id)
    .select('*')
    .single();

  await recordShipmentEvent({
    shipmentId: shipment.id,
    source: 'api',
    status: shipment.shipment_status,
    providerStatus: 'MANIFEST_GENERATED',
    statusDescription: 'Shiprocket manifest PDF generated.',
    dedupeKey: makeDedupeKey([shipment.id, 'manifest', manifestUrl]),
  });

  return {
    success: true,
    data: updated as ShipmentRecord,
    message: 'Shiprocket manifest ready.',
  };
}

/**
 * Generates a single combined Shiprocket PDF URL (label, invoice, or manifest)
 * for all eligible live Shiprocket shipments matching the given order IDs.
 * Local Mumbai, dry-run, cancelled, or prerequisite-missing orders are skipped.
 */
export async function generateBulkShippingDocs(
  orderIds: string[],
  docType: BulkShippingDocType
): Promise<BulkShippingDocResult> {
  const uniqueOrderIds = Array.from(new Set(orderIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueOrderIds.length === 0) {
    return {
      success: false,
      docType,
      includedCount: 0,
      skippedCount: 0,
      includedOrderIds: [],
      error: 'Select at least one order first.',
    };
  }

  const supabase = createAdminClient();
  const { data: shipments, error } = await supabase
    .from('shipments')
    .select('*')
    .in('order_id', uniqueOrderIds)
    .eq('provider', 'shiprocket')
    .neq('shipment_status', 'Cancelled');

  if (error) {
    console.error('[Shipping] Failed to load shipments for bulk docs:', error.message);
    return {
      success: false,
      docType,
      includedCount: 0,
      skippedCount: uniqueOrderIds.length,
      includedOrderIds: [],
      error: "Could not load shipments right now. Please try again.",
    };
  }

  const eligible = ((shipments || []) as ShipmentRecord[]).filter((s) => {
    if (s.is_dry_run) return false;
    if (docType === 'invoice') return Boolean(s.shiprocket_order_id);
    if (docType === 'label') return Boolean(s.awb_code && s.shiprocket_shipment_id);
    // manifest requires AWB + scheduled pickup + shipment ID
    return Boolean(s.awb_code && s.pickup_status === 'scheduled' && s.shiprocket_shipment_id);
  });

  const skippedCount = Math.max(0, uniqueOrderIds.length - eligible.length);
  if (eligible.length === 0) {
    const reqMsg =
      docType === 'invoice'
        ? 'live Shiprocket orders with a created shipment'
        : docType === 'label'
        ? 'live Shiprocket orders with an assigned AWB'
        : 'live Shiprocket orders with an AWB and scheduled pickup';
    return {
      success: false,
      docType,
      includedCount: 0,
      skippedCount,
      includedOrderIds: [],
      error: `No selected orders qualify (requires ${reqMsg}).`,
    };
  }

  const srOrderIds = eligible
    .map((s) => (s.shiprocket_order_id ? Number(s.shiprocket_order_id) : 0))
    .filter((id) => id > 0);
  const srShipmentIds = eligible
    .map((s) => (s.shiprocket_shipment_id ? Number(s.shiprocket_shipment_id) : 0))
    .filter((id) => id > 0);

  let url = '';
  let apiError: string | undefined;

  try {
    if (docType === 'label') {
      const res = await shiprocketClient.generateLabel(srShipmentIds);
      url = res?.label_url ? String(res.label_url).trim() : '';
      if (!url) apiError = res?.message || 'Shiprocket did not return a combined label URL.';
    } else if (docType === 'invoice') {
      const res = await shiprocketClient.generateInvoice(srOrderIds);
      url = res?.invoice_url ? String(res.invoice_url).trim() : '';
      if (!url) apiError = res?.message || 'Shiprocket did not return a combined invoice URL.';
    } else {
      const manifestRes = await fetchManifestUrlWithFallback(srShipmentIds, srOrderIds);
      url = manifestRes.manifestUrl;
      apiError = manifestRes.errorMessage;
    }
  } catch (err) {
    apiError = err instanceof Error ? err.message : `Failed to generate bulk ${docType}.`;
  }

  if (!url) {
    return {
      success: false,
      docType,
      includedCount: 0,
      skippedCount: uniqueOrderIds.length,
      includedOrderIds: [],
      error: apiError || `Shiprocket did not return a ${docType} URL.`,
    };
  }

  const nowIso = new Date().toISOString();
  const eligibleIds = eligible.map((s) => s.id);
  const columnName =
    docType === 'label' ? 'label_url' : docType === 'invoice' ? 'invoice_url' : 'manifest_url';

  await supabase
    .from('shipments')
    .update({ [columnName]: url, last_error: null, updated_at: nowIso })
    .in('id', eligibleIds);

  const eventTag =
    docType === 'label'
      ? 'LABEL_GENERATED'
      : docType === 'invoice'
      ? 'INVOICE_GENERATED'
      : 'MANIFEST_GENERATED';
  const eventDesc =
    docType === 'label'
      ? 'Shipping label generated (bulk).'
      : docType === 'invoice'
      ? 'Shiprocket invoice PDF generated (bulk).'
      : 'Shiprocket manifest PDF generated (bulk).';

  await Promise.all(
    eligible.map((s) =>
      recordShipmentEvent({
        shipmentId: s.id,
        source: 'api',
        status: s.shipment_status,
        providerStatus: eventTag,
        statusDescription: eventDesc,
        dedupeKey: makeDedupeKey([s.id, docType, url]),
      })
    )
  );

  const labelWord = docType === 'label' ? 'label' : docType === 'invoice' ? 'invoice' : 'manifest';
  const skipNote = skippedCount > 0 ? ` (${skippedCount} skipped)` : '';

  return {
    success: true,
    docType,
    url,
    includedCount: eligible.length,
    skippedCount,
    includedOrderIds: eligible.map((s) => s.order_id),
    message: `Generated ${labelWord} PDF for ${eligible.length} order${eligible.length !== 1 ? 's' : ''}${skipNote}.`,
  };
}

export async function cancelShipmentForOrder(shipmentId: string): Promise<ShippingActionResult> {
  const supabase = createAdminClient();
  const { data: shipment, error } = await supabase
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .maybeSingle();

  if (error || !shipment) return { success: false, error: 'Shipment not found.' };
  if (shipment.shipment_status === 'Cancelled') {
    return { success: true, data: shipment as ShipmentRecord, message: 'Shipment already cancelled.' };
  }
  if (shipment.shipment_status === 'Delivered' || shipment.shipment_status === 'RTO Delivered') {
    return { success: false, error: 'Cannot cancel a delivered shipment.' };
  }

  if (!shipment.is_dry_run && shipment.shiprocket_order_id) {
    try {
      await shiprocketClient.cancelOrders([Number(shipment.shiprocket_order_id)]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel shipment on Shiprocket.';
      return { success: false, error: msg };
    }
  }

  const { data: updated } = await supabase
    .from('shipments')
    .update({
      shipment_status: 'Cancelled',
      pickup_status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('id', shipment.id)
    .select('*')
    .single();

  await recordShipmentEvent({
    shipmentId: shipment.id,
    source: 'admin',
    status: 'Cancelled',
    providerStatus: shipment.is_dry_run ? 'DRY_RUN_CANCELLED' : 'CANCELLED',
    statusDescription: 'Shipment cancelled by admin.',
    dedupeKey: makeDedupeKey([shipment.id, 'cancelled', new Date().toISOString().slice(0, 16)]),
  });

  return {
    success: true,
    data: updated as ShipmentRecord,
    isDryRun: shipment.is_dry_run,
    message: 'Shipment cancelled.',
  };
}

export async function trackOrderShipment(
  orderId: string,
  options?: { forceSync?: boolean }
): Promise<{
  success: boolean;
  shipment: ShipmentRecord | null;
  events: ShipmentEventRecord[];
  error?: string;
}> {
  const supabase = createAdminClient();

  const { data: shipment } = await supabase
    .from('shipments')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!shipment) {
    return { success: true, shipment: null, events: [] };
  }

  let latestShipment = shipment as ShipmentRecord;

  // Optionally reconcile live tracking from Shiprocket API (fallback to webhooks)
  const shouldSync =
    options?.forceSync &&
    latestShipment.provider === 'shiprocket' &&
    !latestShipment.is_dry_run &&
    Boolean(latestShipment.awb_code) &&
    !isTerminalShipmentStatus(latestShipment.shipment_status);

  if (shouldSync && latestShipment.awb_code) {
    try {
      const trackRes = await shiprocketClient.trackByAwb(latestShipment.awb_code);
      const td = trackRes?.tracking_data || {};
      const shipTrack = td?.shipment_track?.[0] || {};
      const rawStatus = shipTrack?.current_status || td?.current_status || '';
      const mapped = mapShiprocketStatus(rawStatus, td?.shipment_status);
      const trackUrl = buildTrackingUrl(latestShipment.awb_code, td?.track_url);

      const activities: any[] = Array.isArray(td?.shipment_track_activities)
        ? td.shipment_track_activities
        : [];

      for (const act of activities) {
        const actStatus = mapShiprocketStatus(act?.activity || act?.status);
        const eventTs = act?.date ? new Date(act.date).toISOString() : null;
        await recordShipmentEvent({
          shipmentId: latestShipment.id,
          source: 'tracking_sync',
          status: actStatus,
          providerStatus: act?.status ? String(act.status) : null,
          statusDescription: act?.activity ? String(act.activity) : null,
          location: act?.location ? String(act.location) : null,
          eventTimestamp: eventTs && !Number.isNaN(new Date(eventTs).getTime()) ? eventTs : null,
          dedupeKey: makeDedupeKey([latestShipment.id, 'track', act?.date, act?.activity, act?.location]),
          rawEvent: act,
        });
      }

      const nextStatus =
        mapped !== 'Pending' && shouldAdvanceShipmentStatus(latestShipment.shipment_status, mapped)
          ? mapped
          : latestShipment.shipment_status;

      const deliveredAt =
        nextStatus === 'Delivered' && !latestShipment.delivered_at
          ? new Date().toISOString()
          : latestShipment.delivered_at;

      const { data: updated } = await supabase
        .from('shipments')
        .update({
          shipment_status: nextStatus,
          tracking_url: trackUrl || latestShipment.tracking_url,
          delivered_at: deliveredAt,
          updated_at: new Date().toISOString(),
        })
        .eq('id', latestShipment.id)
        .select('*')
        .single();

      if (updated) {
        latestShipment = updated as ShipmentRecord;
        await syncOrderFromShipment({
          orderId: latestShipment.order_id,
          shipmentStatus: nextStatus,
          courierName: latestShipment.courier_name,
          awbCode: latestShipment.awb_code,
          trackingUrl: latestShipment.tracking_url,
          deliveredAt: latestShipment.delivered_at,
        });
      }
    } catch (err) {
      console.warn('[Shiprocket] Tracking sync fallback error:', err instanceof Error ? err.message : err);
    }
  }

  const { data: events } = await supabase
    .from('shipment_events')
    .select('id, shipment_id, source, status, provider_status, status_description, location, event_timestamp, created_at')
    .eq('shipment_id', latestShipment.id)
    .order('event_timestamp', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  return {
    success: true,
    shipment: latestShipment,
    events: (events || []) as ShipmentEventRecord[],
  };
}

export interface ShiprocketWebhookPayload {
  awb?: string;
  courier_name?: string;
  current_status?: string;
  current_status_id?: number | string;
  shipment_status?: string;
  shipment_status_id?: number | string;
  order_id?: string | number;
  sr_order_id?: string | number;
  shipment_id?: string | number;
  current_timestamp?: string;
  etd?: string;
  scans?: Array<{
    date?: string;
    status?: string;
    activity?: string;
    location?: string;
  }>;
  tracking_url?: string;
}

export async function processShiprocketWebhookEvent(payload: ShiprocketWebhookPayload) {
  const supabase = createAdminClient();
  const awb = payload.awb ? String(payload.awb).trim() : '';
  const srShipmentId = payload.shipment_id ? Number(payload.shipment_id) : null;
  const srOrderId = payload.sr_order_id ? Number(payload.sr_order_id) : null;
  const channelOrderId = payload.order_id ? String(payload.order_id).trim() : '';

  let shipment: ShipmentRecord | null = null;

  if (awb) {
    const { data } = await supabase.from('shipments').select('*').eq('awb_code', awb).maybeSingle();
    shipment = (data as ShipmentRecord) || null;
  }
  if (!shipment && srShipmentId && !Number.isNaN(srShipmentId)) {
    const { data } = await supabase
      .from('shipments')
      .select('*')
      .eq('shiprocket_shipment_id', srShipmentId)
      .maybeSingle();
    shipment = (data as ShipmentRecord) || null;
  }
  if (!shipment && srOrderId && !Number.isNaN(srOrderId)) {
    const { data } = await supabase
      .from('shipments')
      .select('*')
      .eq('shiprocket_order_id', srOrderId)
      .maybeSingle();
    shipment = (data as ShipmentRecord) || null;
  }
  if (!shipment && channelOrderId) {
    const { data } = await supabase
      .from('shipments')
      .select('*')
      .eq('channel_order_id', channelOrderId)
      .maybeSingle();
    shipment = (data as ShipmentRecord) || null;
  }

  if (!shipment) {
    return { matched: false, updated: false };
  }

  const rawStatus = payload.current_status || payload.shipment_status || '';
  const rawStatusId = payload.current_status_id ?? payload.shipment_status_id;
  const mappedStatus = mapShiprocketStatus(rawStatus, rawStatusId);
  const eventTimestamp =
    payload.current_timestamp && !Number.isNaN(new Date(payload.current_timestamp).getTime())
      ? new Date(payload.current_timestamp).toISOString()
      : new Date().toISOString();

  await recordShipmentEvent({
    shipmentId: shipment.id,
    source: 'webhook',
    status: mappedStatus,
    providerStatus: rawStatus || (rawStatusId !== undefined ? String(rawStatusId) : null),
    statusDescription: rawStatus || `Status update (${rawStatusId ?? 'unknown'})`,
    eventTimestamp,
    dedupeKey: makeDedupeKey([
      shipment.id,
      'webhook',
      rawStatus,
      rawStatusId,
      payload.current_timestamp || '',
    ]),
    rawEvent: payload,
  });

  if (Array.isArray(payload.scans)) {
    for (const scan of payload.scans.slice(0, 20)) {
      const scanStatus = mapShiprocketStatus(scan.activity || scan.status);
      const scanTs =
        scan.date && !Number.isNaN(new Date(scan.date).getTime())
          ? new Date(scan.date).toISOString()
          : null;
      await recordShipmentEvent({
        shipmentId: shipment.id,
        source: 'webhook',
        status: scanStatus,
        providerStatus: scan.status || null,
        statusDescription: scan.activity || scan.status || null,
        location: scan.location || null,
        eventTimestamp: scanTs,
        dedupeKey: makeDedupeKey([shipment.id, 'scan', scan.date, scan.activity, scan.location]),
        rawEvent: scan,
      });
    }
  }

  const nextStatus =
    mappedStatus !== 'Pending' && shouldAdvanceShipmentStatus(shipment.shipment_status, mappedStatus)
      ? mappedStatus
      : shipment.shipment_status;

  const courierName = payload.courier_name?.trim() || shipment.courier_name;
  const awbCode = awb || shipment.awb_code;
  const trackingUrl = buildTrackingUrl(awbCode, payload.tracking_url || shipment.tracking_url);
  const deliveredAt =
    nextStatus === 'Delivered' && !shipment.delivered_at ? eventTimestamp : shipment.delivered_at;

  await supabase
    .from('shipments')
    .update({
      shipment_status: nextStatus,
      courier_name: courierName,
      awb_code: awbCode,
      tracking_url: trackingUrl,
      delivered_at: deliveredAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', shipment.id);

  await syncOrderFromShipment({
    orderId: shipment.order_id,
    shipmentStatus: nextStatus,
    courierName,
    awbCode,
    trackingUrl,
    deliveredAt,
  });

  return { matched: true, updated: true, status: nextStatus };
}

export const SELF_DELIVERY_COURIER_NAME = 'Beauty Looks Direct Delivery';

/**
 * Updates local Mumbai self-fulfilled orders using shipments (provider = 'self'),
 * records shipment_events, mirrors courier_name & status onto public.orders,
 * and triggers shipped/delivered email notifications.
 */
export async function updateSelfDeliveryStatus(
  orderId: string,
  nextStatus: 'Out for Delivery' | 'Delivered' | 'Cancelled',
  note?: string | null
): Promise<ShippingActionResult> {
  const supabase = createAdminClient();

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, status, total_amount')
    .eq('id', orderId)
    .maybeSingle();

  if (orderError || !order) {
    return { success: false, error: 'Order not found.' };
  }

  if (order.status === 'cancelled' || order.status === 'failed') {
    return { success: false, error: `Cannot deliver a ${order.status} order.` };
  }

  if (nextStatus !== 'Cancelled' && !['confirmed', 'shipped', 'delivered'].includes(order.status)) {
    return {
      success: false,
      error: `Confirm payment before marking order as "${nextStatus}".`,
    };
  }

  const { data: existing } = await supabase
    .from('shipments')
    .select('*')
    .eq('order_id', orderId)
    .neq('shipment_status', 'Cancelled')
    .maybeSingle();

  if (existing && existing.provider !== 'self') {
    return {
      success: false,
      error: 'This order already has an active Shiprocket shipment. Cancel it before switching to local self-delivery.',
    };
  }

  const nowIso = new Date().toISOString();
  const cleanNote = note?.trim().slice(0, 240) || '';
  const deliveredAt =
    nextStatus === 'Delivered' ? existing?.delivered_at || nowIso : existing?.delivered_at || null;

  let shipmentRow: ShipmentRecord;

  if (!existing) {
    const { count: priorCount } = await supabase
      .from('shipments')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', orderId);
    const suffix = priorCount && priorCount > 0 ? `-S${priorCount + 1}` : '-SELF';
    const channelOrderId = `BL-${order.id.slice(0, 12).toUpperCase()}${suffix}`;

    const { data: inserted, error: insertErr } = await supabase
      .from('shipments')
      .insert({
        order_id: order.id,
        provider: 'self',
        channel_order_id: channelOrderId,
        courier_name: SELF_DELIVERY_COURIER_NAME,
        shipment_status: nextStatus,
        pickup_status: nextStatus === 'Cancelled' ? 'cancelled' : 'self_delivery',
        is_cod: false,
        cod_amount: 0,
        is_dry_run: false,
        delivered_at: deliveredAt,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      console.error('[Shipping] Failed to create local delivery record:', insertErr?.message);
      return { success: false, error: "Could not save local delivery status. Please try again." };
    }
    shipmentRow = inserted as ShipmentRecord;
  } else {
    const { data: updated, error: updateErr } = await supabase
      .from('shipments')
      .update({
        courier_name: SELF_DELIVERY_COURIER_NAME,
        shipment_status: nextStatus,
        pickup_status: nextStatus === 'Cancelled' ? 'cancelled' : 'self_delivery',
        delivered_at: deliveredAt,
        updated_at: nowIso,
      })
      .eq('id', existing.id)
      .select('*')
      .single();

    if (updateErr || !updated) {
      console.error('[Shipping] Failed to update local delivery record:', updateErr?.message);
      return { success: false, error: "Could not update local delivery status. Please try again." };
    }
    shipmentRow = updated as ShipmentRecord;
  }

  const defaultDesc =
    nextStatus === 'Out for Delivery'
      ? 'Out for direct Mumbai delivery by Beauty Looks.'
      : nextStatus === 'Delivered'
      ? 'Delivered directly by Beauty Looks.'
      : 'Local delivery record cancelled by admin.';

  await recordShipmentEvent({
    shipmentId: shipmentRow.id,
    source: 'admin',
    status: nextStatus,
    providerStatus: `SELF_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
    statusDescription: cleanNote ? `${defaultDesc} ${cleanNote}` : defaultDesc,
    location: 'Mumbai',
    eventTimestamp: nowIso,
  });

  if (nextStatus === 'Out for Delivery' || nextStatus === 'Delivered') {
    await syncOrderFromShipment({
      orderId: shipmentRow.order_id,
      shipmentStatus: nextStatus,
      courierName: SELF_DELIVERY_COURIER_NAME,
      awbCode: null,
      trackingUrl: null,
      deliveredAt,
    });
  }

  return {
    success: true,
    data: shipmentRow,
    isDryRun: false,
    message: `Local delivery marked "${nextStatus}".`,
  };
}
