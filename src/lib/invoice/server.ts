import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import {
  DEFAULT_SELLER_GST_SETTINGS,
  resolveSellerGstSettings,
  type RawSiteSettingsGst,
  type SellerGstSettings,
} from './gst';

export interface AssignedInvoiceInfo {
  invoice_number: string;
  invoice_date: string;
}

const INVOICE_ELIGIBLE_STATUSES = new Set(['confirmed', 'shipped', 'delivered']);

/**
 * Loads seller GST settings (Trade Name only; no legal name or bank fields)
 * from public.site_settings, safely falling back to defaults on any error.
 */
export async function getSellerGstSettings(): Promise<SellerGstSettings> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('site_settings')
      .select(
        'trade_name, gstin, business_address, business_phone, whatsapp_support_number, seller_state, seller_state_code, default_hsn_code, default_gst_rate'
      )
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      if (error) {
        console.warn('[Invoice] Failed to load site_settings GST fields:', error.message);
      }
      return { ...DEFAULT_SELLER_GST_SETTINGS };
    }

    return resolveSellerGstSettings(data as RawSiteSettingsGst);
  } catch (err) {
    console.warn(
      '[Invoice] Unexpected error loading seller GST settings:',
      err instanceof Error ? err.message : err
    );
    return { ...DEFAULT_SELLER_GST_SETTINGS };
  }
}

/**
 * Atomically returns an order's existing GST invoice number or assigns the next
 * sequential FY invoice number via public.assign_invoice_number(UUID).
 */
export async function getOrAssignInvoiceNumber(
  orderId: string
): Promise<AssignedInvoiceInfo | null> {
  if (!orderId || !orderId.trim()) return null;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc('assign_invoice_number', {
      p_order_id: orderId,
    });

    if (error) {
      console.error('[Invoice] assign_invoice_number RPC error:', orderId, error.message);
      return null;
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.invoice_number || !row?.invoice_date) return null;

    return {
      invoice_number: String(row.invoice_number),
      invoice_date: String(row.invoice_date),
    };
  } catch (err) {
    console.error(
      '[Invoice] Failed to assign invoice number:',
      orderId,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

/**
 * Ensures sequential FY invoice numbers exist for all eligible (confirmed/shipped/delivered)
 * orders in the given list. Existing numbers are reused without bumping the sequence.
 */
export async function ensureInvoiceNumbers(
  orderIds: string[]
): Promise<Record<string, AssignedInvoiceInfo>> {
  const uniqueIds = Array.from(new Set(orderIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return {};

  const supabase = createAdminClient();
  const result: Record<string, AssignedInvoiceInfo> = {};

  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, status, invoice_number, invoice_date')
    .in('id', uniqueIds);

  if (error || !orders) {
    console.error('[Invoice] Failed to load orders for invoice numbering:', error?.message);
    return result;
  }

  for (const order of orders) {
    if (order.invoice_number && order.invoice_date) {
      result[order.id] = {
        invoice_number: String(order.invoice_number),
        invoice_date: String(order.invoice_date),
      };
      continue;
    }

    if (!INVOICE_ELIGIBLE_STATUSES.has(String(order.status || '').toLowerCase())) {
      continue;
    }

    const assigned = await getOrAssignInvoiceNumber(order.id);
    if (assigned) {
      result[order.id] = assigned;
    }
  }

  return result;
}
