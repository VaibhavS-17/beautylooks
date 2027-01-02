import React from 'react';

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#F5F3EF] text-[#57534E] border-[#E8E2DA]',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-800 border-rose-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  accent: 'bg-[#F5EFE6] text-[#785B38] border-[#DFD2C0]',
};

interface AdminStatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

export function AdminStatusBadge({
  label,
  tone = 'neutral',
  className = '',
}: AdminStatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
}

const ORDER_STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Awaiting payment', tone: 'neutral' },
  payment_verifying: { label: 'Checking payment', tone: 'warning' },
  confirmed: { label: 'Ready to ship', tone: 'accent' },
  shipped: { label: 'Shipped', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  failed: { label: 'Payment failed', tone: 'danger' },
};

export function OrderStatusBadge({ status }: { status: string }) {
  const meta = ORDER_STATUS_META[status] || {
    label: status.replace(/_/g, ' '),
    tone: 'neutral' as BadgeTone,
  };
  return <AdminStatusBadge label={meta.label} tone={meta.tone} />;
}

export function getPlainOrderStatusLabel(status: string): string {
  return ORDER_STATUS_META[status]?.label || status.replace(/_/g, ' ');
}

export function ShipmentStatusBadge({
  status,
  isDryRun,
}: {
  status: string;
  isDryRun?: boolean;
}) {
  let tone: BadgeTone = 'neutral';
  if (status === 'Delivered') tone = 'success';
  else if (status === 'In Transit' || status === 'Out for Delivery' || status === 'Picked Up')
    tone = 'info';
  else if (status === 'Cancelled' || status === 'Exception' || status === 'RTO Initiated' || status === 'RTO Delivered')
    tone = 'danger';
  else tone = 'accent';

  return (
    <AdminStatusBadge
      label={isDryRun ? `${status} (test mode)` : status}
      tone={tone}
    />
  );
}
