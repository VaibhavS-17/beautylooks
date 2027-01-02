export const ORDER_STATUSES = [
  'pending',
  'payment_verifying',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'failed',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Awaiting payment',
  payment_verifying: 'Checking payment',
  confirmed: 'Ready to ship',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  failed: 'Payment failed',
};

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['confirmed', 'failed', 'cancelled'],
  payment_verifying: ['confirmed', 'failed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  failed: [],
};

export const BULK_ORDER_STATUS_OPTIONS: readonly OrderStatus[] = [
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'failed',
];

const ACTIVE_STOCK_STATUSES: readonly OrderStatus[] = [
  'pending',
  'payment_verifying',
  'confirmed',
];

export function getAvailableOrderTransitions(status: OrderStatus): readonly OrderStatus[] {
  return VALID_ORDER_TRANSITIONS[status] ?? [];
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return (VALID_ORDER_TRANSITIONS[from] ?? []).includes(to);
}

export function shouldRestoreStockOnTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ACTIVE_STOCK_STATUSES.includes(from) && (to === 'cancelled' || to === 'failed');
}
