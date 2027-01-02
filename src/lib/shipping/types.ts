export const SHIPMENT_STATUSES = [
  'Pending',
  'Created',
  'AWB Generated',
  'Pickup Scheduled',
  'Picked Up',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'RTO Initiated',
  'RTO Delivered',
  'Cancelled',
  'Exception',
] as const;

export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export interface ParcelDimensions {
  weightKg: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
}

export interface ShippingSettings {
  id: string;
  provider: string;
  is_enabled: boolean;
  dry_run_mode: boolean;
  pickup_location: string;
  pickup_postcode: string | null;
  default_weight_kg: number;
  default_length_cm: number;
  default_breadth_cm: number;
  default_height_cm: number;
  self_fulfil_pincodes: string[];
  self_fulfil_eta: string;
  updated_at?: string;
}

export interface ShipmentRecord {
  id: string;
  order_id: string;
  provider: string;
  channel_order_id: string;
  shiprocket_order_id: number | null;
  shiprocket_shipment_id: number | null;
  awb_code: string | null;
  courier_name: string | null;
  courier_id: number | null;
  tracking_url: string | null;
  shipment_status: ShipmentStatus;
  pickup_status: string | null;
  pickup_scheduled_date: string | null;
  label_url: string | null;
  invoice_url: string | null;
  manifest_url: string | null;
  weight_kg: number;
  length_cm: number;
  breadth_cm: number;
  height_cm: number;
  is_cod: boolean;
  cod_amount: number;
  is_dry_run: boolean;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  delivered_at: string | null;
}

export interface ShipmentEventRecord {
  id: string;
  shipment_id: string;
  source: 'api' | 'webhook' | 'admin' | 'tracking_sync';
  status: string;
  provider_status: string | null;
  status_description: string | null;
  location: string | null;
  event_timestamp: string | null;
  created_at: string;
}

export interface CourierOption {
  courierCompanyId: number;
  courierName: string;
  rate: number;
  codCharges: number;
  estimatedDeliveryDays: string | null;
  etd: string | null;
  rating: number | null;
  isSurface: boolean;
}

export interface ServiceabilityResult {
  success: boolean;
  serviceable: boolean;
  deliveryPostcode: string;
  fulfilmentMode?: 'self' | 'shiprocket';
  isDryRun?: boolean;
  estimatedDeliveryDays: string | null;
  etd: string | null;
  cheapestRate: number | null;
  courierCount: number;
  couriers: CourierOption[];
  message?: string;
  error?: string;
}

export interface ShippingActionResult<T = ShipmentRecord> {
  success: boolean;
  data?: T;
  isDryRun?: boolean;
  message?: string;
  error?: string;
}

export type BulkShippingDocType = 'label' | 'invoice' | 'manifest';

export interface BulkShippingDocResult {
  success: boolean;
  docType: BulkShippingDocType;
  url?: string;
  includedCount: number;
  skippedCount: number;
  includedOrderIds: string[];
  message?: string;
  error?: string;
}
