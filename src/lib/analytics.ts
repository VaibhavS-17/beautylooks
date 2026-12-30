declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  price: number;
  quantity?: number;
}

function sendEvent(eventName: string, params: Record<string, unknown>) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  window.gtag('event', eventName, params);
}

export function trackViewItem(item: AnalyticsItem) {
  sendEvent('view_item', {
    currency: 'INR',
    value: item.price,
    items: [{ ...item, quantity: 1 }],
  });
}

export function trackAddToCart(item: AnalyticsItem) {
  const qty = item.quantity ?? 1;
  sendEvent('add_to_cart', {
    currency: 'INR',
    value: item.price * qty,
    items: [{ ...item, quantity: qty }],
  });
}

export function trackBeginCheckout(items: AnalyticsItem[], value: number, coupon?: string) {
  if (!items.length) return;
  sendEvent('begin_checkout', {
    currency: 'INR',
    value,
    ...(coupon ? { coupon } : {}),
    items,
  });
}

export function trackPurchase(input: {
  transactionId: string;
  value: number;
  shipping?: number;
  coupon?: string;
  items: AnalyticsItem[];
}) {
  sendEvent('purchase', {
    transaction_id: input.transactionId,
    currency: 'INR',
    value: input.value,
    ...(typeof input.shipping === 'number' ? { shipping: input.shipping } : {}),
    ...(input.coupon ? { coupon: input.coupon } : {}),
    items: input.items,
  });
}
