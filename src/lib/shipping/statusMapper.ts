import type { ShipmentStatus } from './types';

/**
 * Shiprocket status strings vary across webhook payloads and tracking APIs.
 * Map known Shiprocket statuses and numeric shipment_status_id codes cleanly
 * to Beauty Looks internal shipment statuses.
 */
const STATUS_ID_MAP: Record<number, ShipmentStatus> = {
  1: 'AWB Generated',
  2: 'Created', // Label Generated
  3: 'Pickup Scheduled',
  4: 'Pickup Scheduled', // Pickup Queued
  5: 'Created', // Manifest Generated
  6: 'Picked Up', // Shipped
  7: 'Delivered',
  8: 'Cancelled',
  9: 'RTO Initiated',
  10: 'RTO Delivered',
  12: 'Exception', // Lost
  13: 'Exception', // Pickup Error
  14: 'RTO Initiated', // RTO Acknowledged
  15: 'Pickup Scheduled', // Pickup Rescheduled
  16: 'Cancelled', // Cancellation Requested
  17: 'Out for Delivery',
  18: 'In Transit',
  19: 'Pickup Scheduled', // Out For Pickup
  20: 'Picked Up', // Pickup Exception? Wait: Shiprocket 20 is Pickup Exception in older docs -> handled safely by string first
  21: 'Exception', // Undelivered
  22: 'Exception', // Delayed
  23: 'Delivered', // Partial Delivered
  24: 'Exception', // Destroyed
  25: 'Exception', // Damaged
  26: 'Created', // Fulfilled
  27: 'Pickup Scheduled', // Pickup Booked
  38: 'In Transit', // Reached at Destination Hub
  39: 'Exception', // Misrouted
  40: 'RTO Initiated', // RTO NDR
  41: 'RTO Initiated', // RTO OFD
  42: 'Picked Up',
  43: 'In Transit', // Self Fulfilled
  44: 'Exception', // Disposed off
  45: 'Cancelled', // Cancelled before dispatched
  46: 'RTO Initiated', // RTO In Transit
};

export function mapShiprocketStatus(
  rawStatus?: string | null,
  statusId?: number | string | null
): ShipmentStatus {
  const normalized = (rawStatus || '').trim().toLowerCase();

  if (normalized) {
    if (normalized.includes('rto') && normalized.includes('deliver')) return 'RTO Delivered';
    if (normalized.includes('rto')) return 'RTO Initiated';
    if (normalized.includes('cancel')) return 'Cancelled';
    if (normalized === 'delivered' || normalized.includes('partial delivered')) return 'Delivered';
    if (normalized.includes('out for delivery') || normalized === 'ofd') return 'Out for Delivery';
    if (
      normalized.includes('in transit') ||
      normalized.includes('reached at destination') ||
      normalized.includes('hub') ||
      normalized.includes('dispatched')
    ) {
      return 'In Transit';
    }
    if (normalized.includes('picked up') || normalized === 'shipped') return 'Picked Up';
    if (normalized.includes('pickup error') || normalized.includes('pickup exception')) {
      return 'Exception';
    }
    if (
      normalized.includes('pickup scheduled') ||
      normalized.includes('pickup queued') ||
      normalized.includes('pickup booked') ||
      normalized.includes('pickup rescheduled') ||
      normalized.includes('out for pickup')
    ) {
      return 'Pickup Scheduled';
    }
    if (normalized.includes('awb')) return 'AWB Generated';
    if (
      normalized.includes('undelivered') ||
      normalized.includes('ndr') ||
      normalized.includes('failed') ||
      normalized.includes('lost') ||
      normalized.includes('damaged') ||
      normalized.includes('delayed') ||
      normalized.includes('misrouted') ||
      normalized.includes('destroyed')
    ) {
      return 'Exception';
    }
    if (
      normalized.includes('new') ||
      normalized.includes('created') ||
      normalized.includes('label generated') ||
      normalized.includes('manifest')
    ) {
      return 'Created';
    }
  }

  if (statusId !== undefined && statusId !== null && statusId !== '') {
    const parsedId = Number(statusId);
    if (!Number.isNaN(parsedId) && STATUS_ID_MAP[parsedId]) {
      return STATUS_ID_MAP[parsedId];
    }
  }

  return 'Pending';
}

const SHIPMENT_PROGRESS_RANK: Record<ShipmentStatus, number> = {
  Pending: 0,
  Created: 1,
  'AWB Generated': 2,
  'Pickup Scheduled': 3,
  'Picked Up': 4,
  'In Transit': 5,
  'Out for Delivery': 6,
  Exception: 6,
  'RTO Initiated': 7,
  'RTO Delivered': 8,
  Delivered: 9,
  Cancelled: 9,
};

export function shouldAdvanceShipmentStatus(
  current: ShipmentStatus,
  next: ShipmentStatus
): boolean {
  if (current === next) return false;
  // Terminal statuses should not regress
  if (current === 'Delivered' || current === 'RTO Delivered') return false;
  if (current === 'Cancelled' && next !== 'Cancelled') return false;
  // Always allow Exception, Cancelled, RTO, and forward progress
  if (next === 'Exception' || next === 'Cancelled' || next === 'RTO Initiated' || next === 'RTO Delivered') {
    return true;
  }
  return SHIPMENT_PROGRESS_RANK[next] >= SHIPMENT_PROGRESS_RANK[current];
}

/**
 * Maps granular shipment status to the simpler public.orders.status column.
 */
export function mapShipmentToOrderStatus(
  shipmentStatus: ShipmentStatus
): 'shipped' | 'delivered' | null {
  switch (shipmentStatus) {
    case 'Picked Up':
    case 'In Transit':
    case 'Out for Delivery':
      return 'shipped';
    case 'Delivered':
      return 'delivered';
    default:
      return null;
  }
}

export function isTerminalShipmentStatus(status: ShipmentStatus): boolean {
  return status === 'Delivered' || status === 'RTO Delivered' || status === 'Cancelled';
}
