import { getShiprocketConfig } from './config';
import { getShiprocketToken } from './shiprocketToken';

export class ShiprocketApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ShiprocketApiError';
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method: 'GET' | 'POST';
  path: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  timeoutMs?: number;
  allowAuthRetry?: boolean;
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, string | number | undefined>): string {
  const url = new URL(`${baseUrl}${path.startsWith('/') ? path : `/${path}`}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return url.toString();
}

function extractErrorMessage(data: any, status: number): string {
  if (typeof data?.message === 'string' && data.message.trim()) return data.message.trim();
  if (typeof data?.error === 'string' && data.error.trim()) return data.error.trim();
  if (data?.errors && typeof data.errors === 'object') {
    const firstKey = Object.keys(data.errors)[0];
    const val = firstKey ? data.errors[firstKey] : null;
    if (Array.isArray(val) && val[0]) return String(val[0]);
    if (typeof val === 'string') return val;
  }
  return `Shiprocket API request failed (HTTP ${status})`;
}

async function shiprocketRequest<T = any>(opts: RequestOptions): Promise<T> {
  const { baseUrl } = getShiprocketConfig();
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const allowAuthRetry = opts.allowAuthRetry ?? true;

  const token = await getShiprocketToken(false);
  const url = buildUrl(baseUrl, opts.path, opts.query);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: opts.method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (res.status === 401 && allowAuthRetry) {
      // Refresh expired/revoked token once and retry safely
      await getShiprocketToken(true);
      return shiprocketRequest<T>({ ...opts, allowAuthRetry: false });
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ShiprocketApiError(extractErrorMessage(data, res.status), res.status, data);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ShiprocketApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ShiprocketApiError('Shiprocket API request timed out', 504);
    }
    throw new ShiprocketApiError(
      err instanceof Error ? err.message : 'Unexpected Shiprocket API error',
      502
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface CreateAdhocOrderPayload {
  order_id: string;
  order_date: string;
  pickup_location: string;
  billing_customer_name: string;
  billing_last_name: string;
  billing_address: string;
  billing_address_2?: string;
  billing_city: string;
  billing_pincode: string;
  billing_state: string;
  billing_country: string;
  billing_email: string;
  billing_phone: string;
  shipping_is_billing: boolean;
  order_items: Array<{
    name: string;
    sku: string;
    units: number;
    selling_price: number;
    discount?: number;
    tax?: number;
    hsn?: string;
  }>;
  payment_method: 'Prepaid' | 'COD';
  sub_total: number;
  length: number;
  breadth: number;
  height: number;
  weight: number;
}

export const shiprocketClient = {
  checkServiceability(params: {
    pickupPostcode: string;
    deliveryPostcode: string;
    cod: 0 | 1;
    weight: number;
    length?: number;
    breadth?: number;
    height?: number;
    declaredValue?: number;
  }) {
    return shiprocketRequest({
      method: 'GET',
      path: '/courier/serviceability/',
      query: {
        pickup_postcode: params.pickupPostcode,
        delivery_postcode: params.deliveryPostcode,
        cod: params.cod,
        weight: params.weight,
        length: params.length,
        breadth: params.breadth,
        height: params.height,
        declared_value: params.declaredValue,
      },
    });
  },

  createAdhocOrder(payload: CreateAdhocOrderPayload) {
    return shiprocketRequest({
      method: 'POST',
      path: '/orders/create/adhoc',
      body: payload,
      // Do not blindly auto-retry non-idempotent POST order creation on transient auth issues
      allowAuthRetry: false,
    });
  },

  assignAwb(payload: { shipment_id: number; courier_id?: number }) {
    return shiprocketRequest({
      method: 'POST',
      path: '/courier/assign/awb',
      body: payload,
    });
  },

  generatePickup(shipmentIds: number[]) {
    return shiprocketRequest({
      method: 'POST',
      path: '/courier/generate/pickup',
      body: { shipment_id: shipmentIds },
    });
  },

  generateLabel(shipmentIds: number[]) {
    return shiprocketRequest({
      method: 'POST',
      path: '/courier/generate/label',
      body: { shipment_id: shipmentIds },
    });
  },

  generateInvoice(orderIds: number[]) {
    return shiprocketRequest({
      method: 'POST',
      path: '/orders/print/invoice',
      body: { ids: orderIds.map(String) },
    });
  },

  async generateManifest(shipmentIds: number[]) {
    try {
      return await shiprocketRequest({
        method: 'POST',
        path: '/manifests/generate',
        body: { shipment_id: shipmentIds },
      });
    } catch (err) {
      // Shiprocket's OpenAPI schema uses "ids" on some deployments while core docs use "shipment_id"
      if (err instanceof ShiprocketApiError && err.status === 422) {
        return shiprocketRequest({
          method: 'POST',
          path: '/manifests/generate',
          body: { ids: shipmentIds },
        });
      }
      throw err;
    }
  },

  printManifest(orderIds: number[]) {
    return shiprocketRequest({
      method: 'POST',
      path: '/manifests/print',
      body: { order_ids: orderIds },
    });
  },

  trackByAwb(awbCode: string) {
    return shiprocketRequest({
      method: 'GET',
      path: `/courier/track/awb/${encodeURIComponent(awbCode)}`,
    });
  },

  cancelOrders(shiprocketOrderIds: number[]) {
    return shiprocketRequest({
      method: 'POST',
      path: '/orders/cancel',
      body: { ids: shiprocketOrderIds },
    });
  },
};
