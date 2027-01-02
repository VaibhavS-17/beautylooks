import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { getShippingSettings } from '@/lib/shipping/config';
import { getSellerGstSettings } from '@/lib/invoice/server';
import OrdersClient from './OrdersClient';

export default async function AdminOrdersPage() {
  const supabase = await createClient();

  let ordersData: any[] | null = null;

  const fullQuery = await supabase
    .from('orders')
    .select(`
      id,
      total_amount,
      status,
      created_at,
      failed_at,
      invoice_number,
      invoice_date,
      shipping_address,
      razorpay_order_id,
      razorpay_payment_id,
      courier_name,
      tracking_number,
      tracking_url,

      profiles (
        full_name,
        phone
      ),
      order_items (
        id,
        quantity,
        unit_price,
        products (
          name,
          images,
          hsn_code,
          gst_rate
        )
      )
    `)
    .order('created_at', { ascending: false });

  ordersData = fullQuery.data as any[] | null;
  const error = fullQuery.error;

  if (error) {
    console.warn('Full admin orders query failed (e.g. unapplied migrations), attempting fallback query. Reason:', error?.message || error?.code || error?.details || String(error));

    // Fallback if recent migrations (like utr_status, razorpay columns) have not been applied yet
    const fallbackResponse = await supabase
      .from('orders')
      .select(`
        id,
        total_amount,
        status,
        created_at,
        shipping_address,
        profiles (
          full_name,
          phone
        ),
        order_items (
          id,
          quantity,
          unit_price,
          products (
            name,
            images
          )
        )
      `)
      .order('created_at', { ascending: false });

    ordersData = fallbackResponse.data as any[] | null;

    if (fallbackResponse.error) {
      console.warn('Fallback admin orders query failed, attempting basic query. Reason:', fallbackResponse.error?.message || fallbackResponse.error?.code || fallbackResponse.error?.details || String(fallbackResponse.error));

      // Basic Stage 3 fallback without joins in case of RLS or relationship issues
      const basicResponse = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });
      ordersData = basicResponse.data as any[] | null;

      if (basicResponse.error) {
        console.error('All queries for admin orders failed:', basicResponse.error?.message || basicResponse.error?.code || basicResponse.error?.details || String(basicResponse.error));
      }
    }
  }

  // Best-effort lookup for latest WhatsApp delivery status per order
  const latestWaByOrder = new Map<string, string>();
  // WhatsApp automation temporarily disabled — re-enable later
  /*
  try {
    const { data: waRows } = await supabase
      .from('whatsapp_logs')
      .select('order_id, status, created_at')
      .not('order_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(500);

    for (const row of waRows || []) {
      if (row.order_id && !latestWaByOrder.has(row.order_id)) {
        latestWaByOrder.set(row.order_id, row.status);
      }
    }
  } catch {
    // Ignore before migration 020 is applied
  }
  */

  const mappedOrders = (ordersData || []).map((ord: any) => ({
    id: ord.id,
    customerName: ord.profiles?.full_name || ord.shipping_address?.fullName || ord.shipping_address?.full_name || 'Guest customer',
    customerEmail: ord.profiles?.phone
      ? `+91 ${ord.profiles.phone}`
      : ord.shipping_address?.phone
        ? `+91 ${String(ord.shipping_address.phone).replace(/^\+?91\s*/, '')}`
        : 'Registered customer',
    customerPhone: ord.profiles?.phone || null,
    amount: Number(ord.total_amount),
    status: ord.status,
    date: new Date(ord.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }),
    createdAtIso: ord.created_at || null,
    invoiceNumber: ord.invoice_number || null,
    invoiceDate: ord.invoice_date || null,
    failedAt: ord.failed_at ? new Date(ord.failed_at).toLocaleString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null,
    shippingAddress: ord.shipping_address,
    razorpayOrderId: ord.razorpay_order_id,
    razorpayPaymentId: ord.razorpay_payment_id,
    courierName: ord.courier_name || null,
    trackingNumber: ord.tracking_number || null,
    trackingUrl: ord.tracking_url || null,
    whatsappStatus: latestWaByOrder.get(ord.id) || null,

    items: (ord.order_items || []).map((item: any) => ({
      name: item.products?.name || 'Product',
      quantity: item.quantity,
      unitPrice: Number(item.unit_price),
      hsnCode: item.products?.hsn_code || null,
      gstRate:
        item.products?.gst_rate !== null && item.products?.gst_rate !== undefined
          ? Number(item.products.gst_rate)
          : null,
      image: Array.isArray(item.products?.images) && item.products.images.length > 0 ? item.products.images[0] : undefined
    }))
  }));

  const [shippingSettings, sellerGstSettings] = await Promise.all([
    getShippingSettings(),
    getSellerGstSettings(),
  ]);

  return (
    <OrdersClient
      initialOrders={mappedOrders}
      initialSelfFulfilPincodes={shippingSettings.self_fulfil_pincodes}
      initialSelfFulfilEta={shippingSettings.self_fulfil_eta}
      sellerGstSettings={sellerGstSettings}
    />
  );
}
