import type { WhatsAppSettings } from './config';

export type WhatsAppEventType =
  | 'order_confirmed'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled'
  | 'payment_failed'
  | 'restock_alert'
  | 'abandoned_cart_reminder'
  | 'admin_new_order'
  | 'admin_new_contact';

export interface TemplateDefinition {
  eventType: WhatsAppEventType;
  defaultName: string;
  category: 'UTILITY' | 'MARKETING';
  settingsToggle: keyof Pick<
    WhatsAppSettings,
    | 'notify_order_confirmed'
    | 'notify_order_shipped'
    | 'notify_order_delivered'
    | 'notify_order_cancelled'
    | 'notify_payment_failed'
    | 'notify_restock_alert'
    | 'notify_abandoned_cart'
    | 'notify_admin_new_order'
    | 'notify_admin_new_contact'
  >;
  label: string;
  description: string;
  variableLabels: string[];
  sampleBody: string;
}

export const TEMPLATE_REGISTRY: Record<WhatsAppEventType, TemplateDefinition> = {
  order_confirmed: {
    eventType: 'order_confirmed',
    defaultName: 'bl_order_confirmed',
    category: 'UTILITY',
    settingsToggle: 'notify_order_confirmed',
    label: 'Order Confirmed',
    description: 'Sent to customer after payment is verified.',
    variableLabels: ['Customer name', 'Short order ID', 'Amount', 'Order URL'],
    sampleBody:
      'Hi {{1}}, thank you for shopping with Beauty Looks Mumbai! Your order #{{2}} of {{3}} is confirmed. Track it here: {{4}}',
  },
  order_shipped: {
    eventType: 'order_shipped',
    defaultName: 'bl_order_shipped',
    category: 'UTILITY',
    settingsToggle: 'notify_order_shipped',
    label: 'Order Shipped',
    description: 'Sent when admin marks order as shipped.',
    variableLabels: ['Customer name', 'Short order ID', 'Courier name', 'Tracking / Order URL'],
    sampleBody:
      'Hi {{1}}, great news! Your Beauty Looks order #{{2}} has been shipped via {{3}}. Tracking: {{4}}',
  },
  order_delivered: {
    eventType: 'order_delivered',
    defaultName: 'bl_order_delivered',
    category: 'UTILITY',
    settingsToggle: 'notify_order_delivered',
    label: 'Order Delivered',
    description: 'Sent when admin marks order as delivered.',
    variableLabels: ['Customer name', 'Short order ID', 'Order URL'],
    sampleBody:
      'Hi {{1}}, your Beauty Looks order #{{2}} has been delivered! We hope you love your products. View order: {{3}}',
  },
  order_cancelled: {
    eventType: 'order_cancelled',
    defaultName: 'bl_order_cancelled',
    category: 'UTILITY',
    settingsToggle: 'notify_order_cancelled',
    label: 'Order Cancelled',
    description: 'Sent when an order is cancelled.',
    variableLabels: ['Customer name', 'Short order ID', 'Support URL'],
    sampleBody:
      'Hi {{1}}, your Beauty Looks order #{{2}} has been cancelled. If you paid online, any eligible refund will reflect within 5–7 business days. Need help? {{3}}',
  },
  payment_failed: {
    eventType: 'payment_failed',
    defaultName: 'bl_payment_failed',
    category: 'UTILITY',
    settingsToggle: 'notify_payment_failed',
    label: 'Payment Failed',
    description: 'Sent when payment fails so customer can retry checkout.',
    variableLabels: ['Customer name', 'Short order ID', 'Retry URL'],
    sampleBody:
      'Hi {{1}}, payment for your Beauty Looks order #{{2}} could not be completed. No worries — you can retry here: {{3}}',
  },
  restock_alert: {
    eventType: 'restock_alert',
    defaultName: 'bl_restock_alert',
    category: 'MARKETING',
    settingsToggle: 'notify_restock_alert',
    label: 'Back-in-Stock Alert',
    description: 'Sent to opted-in restock subscribers when stock goes 0 → > 0.',
    variableLabels: ['Product name', 'Price', 'Product URL'],
    sampleBody:
      'Good news! {{1}} is back in stock at Beauty Looks Mumbai for {{2}}. Shop now before it sells out: {{3}}',
  },
  abandoned_cart_reminder: {
    eventType: 'abandoned_cart_reminder',
    defaultName: 'bl_abandoned_cart',
    category: 'MARKETING',
    settingsToggle: 'notify_abandoned_cart',
    label: 'Abandoned Cart Reminder',
    description: 'Sent once after configured delay for opted-in checkout leads.',
    variableLabels: ['Customer name', 'Item summary', 'Checkout URL'],
    sampleBody:
      'Hi {{1}}, you left {{2}} in your Beauty Looks Mumbai cart! Complete your order now: {{3}}',
  },
  admin_new_order: {
    eventType: 'admin_new_order',
    defaultName: 'bl_admin_new_order',
    category: 'UTILITY',
    settingsToggle: 'notify_admin_new_order',
    label: 'Admin: New Order Alert',
    description: 'Sent to admin alert numbers on every confirmed order.',
    variableLabels: ['Short order ID', 'Customer name', 'Amount', 'Item count', 'Admin URL'],
    sampleBody:
      'New confirmed order #{{1}} from {{2}} — {{3}} ({{4}} items). Open: {{5}}',
  },
  admin_new_contact: {
    eventType: 'admin_new_contact',
    defaultName: 'bl_admin_new_contact',
    category: 'UTILITY',
    settingsToggle: 'notify_admin_new_contact',
    label: 'Admin: New Contact Message',
    description: 'Sent to admin alert numbers on contact form submissions.',
    variableLabels: ['Sender name', 'Subject', 'Phone', 'Admin URL'],
    sampleBody:
      'New contact message from {{1}} ({{3}}): "{{2}}". View: {{4}}',
  },
};

export const ALL_EVENT_TYPES = Object.keys(TEMPLATE_REGISTRY) as WhatsAppEventType[];

export function resolveTemplateName(
  eventType: WhatsAppEventType,
  overrides?: Record<string, string> | null
): string {
  const custom = overrides?.[eventType]?.trim();
  if (custom) return custom;
  return TEMPLATE_REGISTRY[eventType].defaultName;
}

export function sanitizeTemplateParam(value: string | number | null | undefined, fallback = '-'): string {
  const str = String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (!str) return fallback;
  return str.slice(0, 1024);
}

export function buildBodyComponents(params: Array<string | number | null | undefined>) {
  return [
    {
      type: 'body' as const,
      parameters: params.map((p) => ({
        type: 'text' as const,
        text: sanitizeTemplateParam(p),
      })),
    },
  ];
}
