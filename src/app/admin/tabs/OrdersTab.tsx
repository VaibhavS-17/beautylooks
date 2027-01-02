'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  Search,
  Loader2,
  MapPin,
  CreditCard,
  CheckSquare,
  Square,
  Download,
  Truck,
  X,
  Printer,
  FileText,
  ClipboardList,
  Tag,
  MoreHorizontal,
  Calendar,
  ShoppingBag,
  Phone,
  ChevronDown,
} from 'lucide-react';
import Image from 'next/image';
import { formatPrice } from '@/lib/data';
import { OrderShiprocketPanel } from '@/components/admin/OrderShiprocketPanel';
import { SelfDeliveryPincodeManager } from '@/components/admin/SelfDeliveryPincodeManager';
import {
  InvoicePrintView,
  type PrintableInvoiceOrder,
} from '@/components/shared/InvoicePrintView';
import {
  LocalDeliveryLabelsPrintView,
  LocalDispatchSheetPrintView,
  type LocalDeliveryPrintOrder,
} from '@/components/admin/LocalPrintDocuments';
import {
  ensureInvoiceNumbersAction,
  generateBulkShippingDocsAction,
} from '@/app/actions/shippingActions';
import type { SellerGstSettings } from '@/lib/invoice/gst';
import type { BulkShippingDocType } from '@/lib/shipping/types';
import {
  BULK_ORDER_STATUS_OPTIONS,
  ORDER_STATUS_LABELS,
  canTransitionOrderStatus,
  getAvailableOrderTransitions,
  shouldRestoreStockOnTransition,
  type OrderStatus,
} from '@/lib/orderStatus';
import AdminConfirmationModal from '../components/AdminConfirmationModal';
import { exportToCsv } from '../utils/exportToCsv';
import {
  ActionMenu,
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
  AdminStatusBadge,
  CollapsibleSection,
  OrderStatusBadge,
  SlideOverDrawer,
} from '@/components/admin/ui';

interface AdminOrder {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  amount: number;
  status: OrderStatus;
  date: string;
  createdAtIso?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  failedAt?: string | null;
  shippingAddress?: any;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  courierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  whatsappStatus?: string | null;
  items?: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    hsnCode?: string | null;
    gstRate?: number | null;
    image?: string;
  }>;
}

interface OrderStatusUpdateResult {
  success: boolean;
  error?: string;
  warning?: string;
  stockRestored?: boolean;
}

interface OrdersTabProps {
  orders: AdminOrder[];
  updatingOrderId: string | null;
  handleOrderStatus: (
    id: string,
    status: OrderStatus,
    shippingMeta?: { courierName?: string; trackingNumber?: string; trackingUrl?: string },
    options?: { silent?: boolean }
  ) => Promise<OrderStatusUpdateResult>;
  selfFulfilPincodes?: string[];
  selfFulfilEta?: string;
  onSelfFulfilUpdated?: (nextPincodes: string[], nextEta: string) => void;
  sellerGstSettings?: SellerGstSettings;
}

type StatusTab = 'all' | 'to-ship' | 'payment_verifying' | 'shipped' | 'delivered' | 'closed' | 'pending';

export default function OrdersTab({
  orders,
  updatingOrderId,
  handleOrderStatus,
  selfFulfilPincodes = [],
  selfFulfilEta = '1-2 business days',
  onSelfFulfilUpdated,
  sellerGstSettings,
}: OrdersTabProps) {
  const searchParams = useSearchParams();
  const [orderSearch, setOrderSearch] = useState('');
  const [activeTab, setActiveTab] = useState<StatusTab>('all');
  const [showDateFilters, setShowDateFilters] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isDeliveryDrawerOpen, setIsDeliveryDrawerOpen] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>('shipped');
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [busyDocAction, setBusyDocAction] = useState<string | null>(null);
  const [invoiceMap, setInvoiceMap] = useState<
    Record<string, { invoice_number: string; invoice_date: string }>
  >({});
  const [printJob, setPrintJob] = useState<
    | { mode: 'invoice'; orders: PrintableInvoiceOrder[] }
    | { mode: 'label'; orders: LocalDeliveryPrintOrder[] }
    | { mode: 'dispatch'; orders: LocalDeliveryPrintOrder[] }
    | null
  >(null);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    isDanger: boolean;
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    isDanger: false,
    action: async () => {},
  });
  const [isModalLoading, setIsModalLoading] = useState(false);

  const [shipModalOrder, setShipModalOrder] = useState<AdminOrder | null>(null);
  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');

  // Sync URL query params (?status=... and ?order=...)
  useEffect(() => {
    const statusParam = searchParams.get('status');
    if (
      statusParam === 'to-ship' ||
      statusParam === 'payment_verifying' ||
      statusParam === 'shipped' ||
      statusParam === 'delivered' ||
      statusParam === 'closed' ||
      statusParam === 'pending'
    ) {
      setActiveTab(statusParam);
      setCurrentPage(1);
    }
    const orderParam = searchParams.get('order');
    if (orderParam && orders.some((o) => o.id === orderParam)) {
      setSelectedOrderId(orderParam);
    }
  }, [searchParams, orders]);

  useEffect(() => {
    if (!printJob) return;
    const handleAfterPrint = () => setPrintJob(null);
    window.addEventListener('afterprint', handleAfterPrint);
    const timer = window.setTimeout(() => {
      window.print();
    }, 120);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printJob]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const isLocalPincode = (order: AdminOrder) => {
    const pc = String(order.shippingAddress?.pincode || order.shippingAddress?.zip || '')
      .replace(/\D/g, '')
      .slice(0, 6);
    return /^\d{6}$/.test(pc) && selfFulfilPincodes.includes(pc);
  };

  const tabCounts = useMemo(() => {
    const counts = {
      all: orders.length,
      toShip: 0,
      paymentVerifying: 0,
      shipped: 0,
      delivered: 0,
      closed: 0,
      pending: 0,
    };
    for (const o of orders) {
      if (o.status === 'confirmed' || o.status === 'payment_verifying') counts.toShip += 1;
      if (o.status === 'payment_verifying') counts.paymentVerifying += 1;
      if (o.status === 'shipped') counts.shipped += 1;
      if (o.status === 'delivered') counts.delivered += 1;
      if (o.status === 'cancelled' || o.status === 'failed') counts.closed += 1;
      if (o.status === 'pending') counts.pending += 1;
    }
    return counts;
  }, [orders]);

  const statusTabs: Array<{ id: StatusTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: tabCounts.all },
    { id: 'to-ship', label: 'To ship', count: tabCounts.toShip },
    ...(tabCounts.paymentVerifying > 0
      ? [{ id: 'payment_verifying' as const, label: 'Payment check', count: tabCounts.paymentVerifying }]
      : []),
    { id: 'shipped', label: 'Shipped', count: tabCounts.shipped },
    { id: 'delivered', label: 'Delivered', count: tabCounts.delivered },
    { id: 'closed', label: 'Cancelled / Failed', count: tabCounts.closed },
    ...(tabCounts.pending > 0
      ? [{ id: 'pending' as const, label: 'Awaiting payment', count: tabCounts.pending }]
      : []),
  ];

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const q = orderSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        o.customerName.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        String(o.shippingAddress?.pincode || '').includes(q);

      let matchesTab = true;
      if (activeTab === 'to-ship') matchesTab = o.status === 'confirmed' || o.status === 'payment_verifying';
      else if (activeTab === 'payment_verifying') matchesTab = o.status === 'payment_verifying';
      else if (activeTab === 'shipped') matchesTab = o.status === 'shipped';
      else if (activeTab === 'delivered') matchesTab = o.status === 'delivered';
      else if (activeTab === 'closed') matchesTab = o.status === 'cancelled' || o.status === 'failed';
      else if (activeTab === 'pending') matchesTab = o.status === 'pending';

      let matchesDate = true;
      if (startDate || endDate) {
        const orderDate = new Date(o.createdAtIso || o.date);
        if (startDate) matchesDate = matchesDate && orderDate >= new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          matchesDate = matchesDate && orderDate <= end;
        }
      }

      return matchesSearch && matchesTab && matchesDate;
    });
  }, [orders, orderSearch, activeTab, startDate, endDate]);

  const totalPages = Math.ceil(filteredOrders.length / pageSize) || 1;
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toPrintableInvoiceOrder = (
    o: AdminOrder,
    assignedMap: Record<string, { invoice_number: string; invoice_date: string }>
  ): PrintableInvoiceOrder => {
    const info = assignedMap[o.id] || invoiceMap[o.id];
    return {
      id: o.id,
      status: o.status,
      createdAt: o.createdAtIso || o.date,
      invoiceNumber: info?.invoice_number || o.invoiceNumber || null,
      invoiceDate: info?.invoice_date || o.invoiceDate || null,
      totalAmount: o.amount,
      paymentId: o.razorpayPaymentId || null,
      shippingAddress: o.shippingAddress,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      customerPhone: o.customerPhone || null,
      items: (o.items || []).map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        hsnCode: item.hsnCode || null,
        gstRate: item.gstRate ?? null,
        image: item.image,
      })),
    };
  };

  const toLocalDeliveryPrintOrder = (
    o: AdminOrder,
    assignedMap: Record<string, { invoice_number: string; invoice_date: string }>,
    riderNote?: string
  ): LocalDeliveryPrintOrder => {
    const info = assignedMap[o.id] || invoiceMap[o.id];
    const items = o.items || [];
    const itemCount = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    return {
      id: o.id,
      invoiceNumber: info?.invoice_number || o.invoiceNumber || null,
      customerName: o.customerName,
      customerPhone: o.customerPhone || null,
      totalAmount: o.amount,
      shippingAddress: o.shippingAddress,
      itemCount,
      riderNote: riderNote?.trim() || null,
    };
  };

  const triggerLocalPrint = async (
    targetOrders: AdminOrder[],
    mode: 'invoice' | 'label' | 'dispatch',
    options?: { filterToAllowlist?: boolean; riderNote?: string }
  ) => {
    const confirmedOnly = targetOrders.filter((o) =>
      ['confirmed', 'shipped', 'delivered'].includes(o.status)
    );
    const eligible = options?.filterToAllowlist
      ? confirmedOnly.filter((o) => isLocalPincode(o))
      : confirmedOnly;

    const skipped = targetOrders.length - eligible.length;
    if (eligible.length === 0) {
      toast.error(
        options?.filterToAllowlist
          ? 'None of the selected orders are local Mumbai orders ready to print.'
          : 'Confirm payment before printing.'
      );
      return;
    }

    setBusyDocAction(`local-${mode}`);
    try {
      const assignedRes = await ensureInvoiceNumbersAction(eligible.map((o) => o.id));
      const freshMap = assignedRes.success ? assignedRes.invoices : {};
      if (Object.keys(freshMap).length > 0) {
        setInvoiceMap((prev) => ({ ...prev, ...freshMap }));
      }
      if (skipped > 0) {
        toast.success(`Prepared ${eligible.length} local order${eligible.length !== 1 ? 's' : ''} (${skipped} skipped).`);
      }
      if (mode === 'invoice') {
        setPrintJob({
          mode: 'invoice',
          orders: eligible.map((o) => toPrintableInvoiceOrder(o, freshMap)),
        });
      } else {
        setPrintJob({
          mode,
          orders: eligible.map((o) => toLocalDeliveryPrintOrder(o, freshMap, options?.riderNote)),
        });
      }
    } catch {
      toast.error('Could not prepare the print document right now.');
    } finally {
      setBusyDocAction(null);
    }
  };

  const handleBulkShiprocketDoc = async (docType: BulkShippingDocType) => {
    const ids = Array.from(selectedOrders);
    if (ids.length === 0) return;
    setBusyDocAction(`sr-${docType}`);
    try {
      const res = await generateBulkShippingDocsAction(ids, docType);
      if (!res.success || !res.url) {
        toast.error(res.error || `Could not create the combined ${docType} PDF.`, { duration: 5000 });
        return;
      }
      toast.success(res.message || `Combined ${docType} PDF ready.`);
      const opened = window.open(res.url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        toast.success('Popup blocked — allow popups for this site or open the PDF from an order.', {
          duration: 6000,
        });
      }
    } catch {
      toast.error(`Could not create the combined ${docType} PDF.`);
    } finally {
      setBusyDocAction(null);
    }
  };

  const toggleSelectAll = () => {
    if (selectedOrders.size === paginatedOrders.length && paginatedOrders.length > 0) {
      setSelectedOrders(new Set());
    } else {
      setSelectedOrders(new Set(paginatedOrders.map((o) => o.id)));
    }
  };

  const toggleSelectOrder = (orderId: string) => {
    setSelectedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const requestStatusChange = (order: AdminOrder, nextStatus: OrderStatus) => {
    if (nextStatus === 'shipped') {
      setShipModalOrder(order);
      setCourierName(order.courierName || '');
      setTrackingNumber(order.trackingNumber || '');
      setTrackingUrl(order.trackingUrl || '');
      return;
    }

    const notes: string[] = [];
    if (order.status === 'pending' && nextStatus === 'confirmed') {
      notes.push('This manually confirms payment and counts the order toward sales.');
    }
    if (shouldRestoreStockOnTransition(order.status, nextStatus)) {
      notes.push('The reserved items will be added back to stock.');
    }

    const baseMessage = `Move order #${order.id.slice(0, 8)} to "${ORDER_STATUS_LABELS[nextStatus]}"?`;
    const fullMessage = notes.length > 0 ? `${baseMessage} ${notes.join(' ')}` : baseMessage;
    setConfirmModal({
      isOpen: true,
      title: 'Update order status?',
      message: fullMessage,
      isDanger: nextStatus === 'cancelled' || nextStatus === 'failed',
      action: async () => {
        setIsModalLoading(true);
        try {
          await handleOrderStatus(order.id, nextStatus);
        } finally {
          setIsModalLoading(false);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const submitShipModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipModalOrder) return;
    setIsModalLoading(true);
    await handleOrderStatus(shipModalOrder.id, 'shipped', {
      courierName: courierName.trim() || undefined,
      trackingNumber: trackingNumber.trim() || undefined,
      trackingUrl: trackingUrl.trim() || undefined,
    });
    setIsModalLoading(false);
    setShipModalOrder(null);
  };

  const requestBulkAction = () => {
    const selectedOrderObjects = orders.filter((o) => selectedOrders.has(o.id));
    const eligibleOrders = selectedOrderObjects.filter((o) => canTransitionOrderStatus(o.status, bulkStatus));
    const skippedCount = selectedOrderObjects.length - eligibleOrders.length;

    if (eligibleOrders.length === 0) {
      toast.error(`None of the selected orders can move to "${ORDER_STATUS_LABELS[bulkStatus]}".`);
      return;
    }

    const notes: string[] = [];
    if (skippedCount > 0) {
      notes.push(`${skippedCount} order${skippedCount !== 1 ? 's' : ''} will be skipped.`);
    }
    if (bulkStatus === 'confirmed' && eligibleOrders.some((o) => o.status === 'pending')) {
      notes.push('Pending orders will be manually confirmed.');
    }
    if (eligibleOrders.some((o) => shouldRestoreStockOnTransition(o.status, bulkStatus))) {
      notes.push('Reserved items will be added back to stock for cancelled or failed orders.');
    }

    const baseMessage = `Update ${eligibleOrders.length} order${eligibleOrders.length !== 1 ? 's' : ''} to "${ORDER_STATUS_LABELS[bulkStatus]}"?`;
    setConfirmModal({
      isOpen: true,
      title: 'Update selected orders?',
      message: notes.length > 0 ? `${baseMessage} ${notes.join(' ')}` : baseMessage,
      isDanger: bulkStatus === 'cancelled' || bulkStatus === 'failed',
      action: async () => {
        setIsModalLoading(true);
        setIsBulkUpdating(true);
        let updatedCount = 0;
        let failedCount = 0;
        let warningCount = 0;

        try {
          for (const order of eligibleOrders) {
            const res = await handleOrderStatus(order.id, bulkStatus, undefined, { silent: true });
            if (res.success) {
              updatedCount += 1;
              if (res.warning) warningCount += 1;
            } else {
              failedCount += 1;
            }
          }
          setSelectedOrders(new Set());

          const parts: string[] = [];
          if (updatedCount > 0) parts.push(`Updated ${updatedCount}`);
          if (skippedCount > 0) parts.push(`skipped ${skippedCount}`);
          if (failedCount > 0) parts.push(`${failedCount} failed`);
          if (warningCount > 0) parts.push(`${warningCount} stock warning`);

          const summary = `${parts.join(', ')}.`;
          if (failedCount > 0 || warningCount > 0) toast.error(summary, { duration: 6000 });
          else toast.success(summary);
        } finally {
          setIsBulkUpdating(false);
          setIsModalLoading(false);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Order ID',
      'Customer Name',
      'Phone / Email',
      'Amount',
      'Status',
      'Order Date',
      'Payment Order Ref',
      'Payment Ref',
    ];
    const rows = filteredOrders.map((o) => [
      o.id,
      o.customerName,
      o.customerEmail,
      o.amount,
      ORDER_STATUS_LABELS[o.status] || o.status,
      o.date,
      o.razorpayOrderId || '',
      o.razorpayPaymentId || '',
    ]);
    exportToCsv('beautylooks_orders', headers, rows);
  };

  const addr = activeOrder?.shippingAddress;
  const activePhone = addr?.phone || activeOrder?.customerPhone || null;

  return (
    <div className="space-y-5 animate-fade-in" suppressHydrationWarning>
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        isDanger={confirmModal.isDanger}
        isLoading={isModalLoading}
        onConfirm={confirmModal.action}
        onClose={() => !isModalLoading && setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Mark Shipped Modal */}
      {shipModalOrder && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[80] bg-[#1C1917]/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={submitShipModal}
            className="bg-white rounded-xl border border-[#E8E2DA] shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[#1C1917] flex items-center gap-2">
                  <Truck size={17} className="text-[#8F6E47]" />
                  Mark order as shipped
                </h3>
                <p className="text-xs text-[#68625B] mt-0.5">
                  Order #{shipModalOrder.id.slice(0, 8)} — optional tracking info sent to the customer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isModalLoading && setShipModalOrder(null)}
                className="p-1.5 rounded-lg hover:bg-[#F5F3EF] text-[#68625B] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Courier name (optional)
                </label>
                <input
                  type="text"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="e.g., Delhivery, Blue Dart"
                  className="w-full px-3 py-2 text-sm border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Tracking number (optional)
                </label>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g., 1234567890"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Tracking link (optional)
                </label>
                <input
                  type="url"
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                  placeholder="https://track.example.com/..."
                  className="w-full px-3 py-2 text-sm border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E8E2DA]">
              <button
                type="button"
                disabled={isModalLoading}
                onClick={() => setShipModalOrder(null)}
                className="px-4 py-2 rounded-lg border border-[#E8E2DA] text-sm font-medium text-[#1C1917] hover:bg-[#F5F3EF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isModalLoading}
                className="px-4 py-2 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isModalLoading && <Loader2 size={14} className="animate-spin" />}
                Save & notify customer
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Delivery Areas Drawer */}
      <SlideOverDrawer
        isOpen={isDeliveryDrawerOpen}
        onClose={() => setIsDeliveryDrawerOpen(false)}
        title="Local delivery areas"
        subtitle="Mumbai pincodes handled directly by your team"
        size="md"
      >
        <AdminCard padding="md">
          <SelfDeliveryPincodeManager
            inline
            pincodes={selfFulfilPincodes}
            eta={selfFulfilEta}
            onUpdated={(nextPincodes, nextEta) => {
              onSelfFulfilUpdated?.(nextPincodes, nextEta);
            }}
          />
        </AdminCard>
      </SlideOverDrawer>

      {/* Order Detail Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(activeOrder)}
        onClose={() => setSelectedOrderId(null)}
        title={activeOrder ? `Order #${activeOrder.id.slice(0, 8)}` : 'Order details'}
        subtitle={
          activeOrder && (
            <>
              <span>{activeOrder.date}</span>
              <span>·</span>
              <span className="font-semibold text-[#1C1917]">{formatPrice(activeOrder.amount)}</span>
            </>
          )
        }
        size="lg"
      >
        {activeOrder && (
          <div className="space-y-4">
            {/* Status bar */}
            <AdminCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <OrderStatusBadge status={activeOrder.status} />
                {isLocalPincode(activeOrder) ? (
                  <AdminStatusBadge label="Local delivery" tone="neutral" />
                ) : (
                  <AdminStatusBadge label="Courier" tone="neutral" />
                )}
              </div>

              {updatingOrderId === activeOrder.id ? (
                <Loader2 size={16} className="animate-spin text-[#8F6E47]" />
              ) : (() => {
                const nextOptions = getAvailableOrderTransitions(activeOrder.status);
                if (nextOptions.length === 0) return null;
                return (
                  <select
                    value={activeOrder.status}
                    onChange={(e) => requestStatusChange(activeOrder, e.target.value as OrderStatus)}
                    className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-sm font-medium text-[#1C1917] focus:outline-none focus:border-[#8F6E47] cursor-pointer"
                    aria-label="Change order status"
                  >
                    <option value={activeOrder.status} hidden>
                      Update status…
                    </option>
                    {nextOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        Mark as {ORDER_STATUS_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                );
              })()}
            </AdminCard>

            {/* Primary Fulfillment Card */}
            <OrderShiprocketPanel
              orderId={activeOrder.id}
              orderStatus={activeOrder.status}
              deliveryPostcode={addr?.pincode || addr?.zip || null}
              orderAmount={activeOrder.amount}
              selfFulfilPincodes={selfFulfilPincodes}
              onPrintLocalInvoice={() => triggerLocalPrint([activeOrder], 'invoice')}
              onPrintLocalLabel={(riderNote) =>
                triggerLocalPrint([activeOrder], 'label', { riderNote })
              }
            />

            {/* Items Ordered */}
            <AdminCard>
              <div className="px-4 py-3 border-b border-[#E8E2DA] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Items ({activeOrder.items?.length || 0})
                </h3>
                <span className="text-sm font-semibold text-[#1C1917] tabular-nums">
                  {formatPrice(activeOrder.amount)}
                </span>
              </div>
              <ul className="divide-y divide-[#E8E2DA]">
                {(activeOrder.items || []).map((item, idx) => (
                  <li key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#F5F3EF] border border-[#E8E2DA] shrink-0 relative">
                        {item.image ? (
                          <Image src={item.image} alt={item.name} fill sizes="44px" className="object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#9C948A]">
                            <ShoppingBag size={14} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1917] truncate">{item.name}</p>
                        <p className="text-xs text-[#68625B]">
                          {item.quantity} × {formatPrice(item.unitPrice)}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-medium text-[#1C1917] shrink-0 tabular-nums">
                      {formatPrice(item.unitPrice * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </AdminCard>

            {/* Customer & Delivery Address */}
            <AdminCard padding="md" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#1C1917] flex items-center gap-2">
                  <MapPin size={15} className="text-[#8F6E47]" />
                  Customer & delivery address
                </h3>
                {activePhone && (
                  <a
                    href={`tel:${String(activePhone).replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#785B38] hover:underline"
                  >
                    <Phone size={12} />
                    Call
                  </a>
                )}
              </div>

              {addr ? (
                <div className="text-sm text-[#1C1917] space-y-0.5 leading-relaxed">
                  <p className="font-medium">{addr.fullName || addr.full_name || activeOrder.customerName}</p>
                  {addr.phone && <p className="text-[#68625B]">{addr.phone}</p>}
                  <p className="text-[#57534E]">{addr.line1 || addr.addressLine1 || addr.address_line1 || '—'}</p>
                  {(addr.line2 || addr.addressLine2 || addr.address_line2) && (
                    <p className="text-[#57534E]">{addr.line2 || addr.addressLine2 || addr.address_line2}</p>
                  )}
                  <p className="text-[#57534E]">
                    {addr.city || '—'}, {addr.state || '—'} — <span className="font-mono text-xs">{addr.pincode || addr.zip || '—'}</span>
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[#68625B]">No delivery address saved for this order.</p>
              )}
            </AdminCard>

            {/* Tracking info (manual) */}
            {(activeOrder.courierName || activeOrder.trackingNumber || activeOrder.trackingUrl) && (
              <AdminCard padding="md" className="space-y-2 text-sm">
                <h3 className="text-sm font-semibold text-[#1C1917] flex items-center gap-2">
                  <Truck size={15} className="text-[#8F6E47]" />
                  Tracking details
                </h3>
                {activeOrder.courierName && (
                  <p className="text-[#57534E]">
                    Courier: <span className="text-[#1C1917] font-medium">{activeOrder.courierName}</span>
                  </p>
                )}
                {activeOrder.trackingNumber && (
                  <p className="text-[#57534E]">
                    Tracking number: <span className="font-mono text-xs text-[#1C1917]">{activeOrder.trackingNumber}</span>
                  </p>
                )}
                {activeOrder.trackingUrl && (
                  <a
                    href={activeOrder.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-sm font-medium text-[#785B38] hover:underline"
                  >
                    Open tracking link
                  </a>
                )}
              </AdminCard>
            )}

            {/* Collapsible Payment Reference */}
            <CollapsibleSection
              title="Payment reference"
              description="Order and payment IDs for bank or support checks"
            >
              <div className="space-y-1.5 text-xs text-[#57534E]">
                <div className="flex items-center gap-2">
                  <CreditCard size={13} className="text-[#8F6E47]" />
                  <span>Full order ID: <span className="font-mono text-[#1C1917]">{activeOrder.id}</span></span>
                </div>
                {activeOrder.razorpayOrderId && (
                  <p>Payment order ref: <span className="font-mono text-[#1C1917]">{activeOrder.razorpayOrderId}</span></p>
                )}
                <p>
                  Payment ID:{' '}
                  <span className="font-mono text-[#1C1917]">
                    {activeOrder.razorpayPaymentId || 'Not paid yet'}
                  </span>
                </p>
                {activeOrder.failedAt && (
                  <p className="text-rose-700 font-medium pt-1">
                    Payment failed at: <span className="font-mono">{activeOrder.failedAt}</span>
                  </p>
                )}
              </div>
            </CollapsibleSection>
          </div>
        )}
      </SlideOverDrawer>

      {/* Page Header */}
      <AdminPageHeader
        title="Orders"
        description="Track customer orders, print slips, and arrange delivery."
        actions={
          <>
            <button
              type="button"
              onClick={() => setIsDeliveryDrawerOpen(true)}
              className="px-3.5 py-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <MapPin size={15} className="text-[#8F6E47]" />
              <span>Delivery areas</span>
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-[#F5F3EF] text-[#68625B] tabular-nums">
                {selfFulfilPincodes.length}
              </span>
            </button>
            <ActionMenu
              ariaLabel="Order options"
              trigger={<MoreHorizontal size={17} />}
              buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
              items={[
                {
                  label: `Export CSV (${filteredOrders.length})`,
                  icon: <Download size={15} />,
                  onClick: handleExportCsv,
                },
              ]}
            />
          </>
        }
      />

      {/* Quick Status Tabs */}
      <div className="relative">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-8 border-b border-[#E8E2DA]">
        {statusTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setCurrentPage(1);
                setSelectedOrders(new Set());
              }}
              className={`px-3 py-2 text-sm font-medium whitespace-nowrap inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#8F6E47] text-[#1C1917]'
                  : 'border-transparent text-[#68625B] hover:text-[#1C1917]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                  isActive ? 'bg-[#F5EFE6] text-[#785B38]' : 'bg-[#F5F3EF] text-[#68625B]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
        </div>
        <div className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-px w-8 bg-gradient-to-l from-[#FAF9F7] to-transparent" />
      </div>

      {/* Search & Date Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9C948A]" />
          <input
            type="text"
            placeholder="Search customer, order #, or pincode…"
            value={orderSearch}
            onChange={(e) => {
              setOrderSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9 pr-4 py-2 border border-[#E8E2DA] rounded-lg text-sm focus:outline-none focus:border-[#8F6E47] bg-white w-full text-[#1C1917] placeholder:text-[#9C948A]"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowDateFilters((v) => !v)}
          className={`px-3.5 py-2 border rounded-lg text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            showDateFilters || startDate || endDate
              ? 'bg-[#F5EFE6] border-[#DFD2C0] text-[#785B38]'
              : 'bg-white border-[#E8E2DA] text-[#1C1917] hover:bg-[#F5F3EF]'
          }`}
        >
          <Calendar size={15} />
          <span>Dates</span>
        </button>

        {(orderSearch || startDate || endDate || activeTab !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setOrderSearch('');
              setStartDate('');
              setEndDate('');
              setActiveTab('all');
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm font-medium text-[#785B38] hover:underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      {showDateFilters && (
        <AdminCard padding="sm" className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-[#68625B]">
            From
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] bg-white focus:outline-none focus:border-[#8F6E47]"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-[#68625B]">
            To
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] bg-white focus:outline-none focus:border-[#8F6E47]"
            />
          </label>
        </AdminCard>
      )}

      {/* Calm Bulk Actions Bar */}
      {selectedOrders.size > 0 && (
        <div className="bg-[#1C1917] text-white px-4 py-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-fade-in">
          <span className="text-sm font-medium">
            {selectedOrders.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
              className="bg-white/10 text-white border border-white/20 rounded-lg py-1.5 px-3 text-sm outline-none"
            >
              {BULK_ORDER_STATUS_OPTIONS.map((statusOption) => (
                <option key={statusOption} value={statusOption} className="text-black">
                  Mark as {ORDER_STATUS_LABELS[statusOption]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={requestBulkAction}
              disabled={isBulkUpdating || busyDocAction !== null}
              className="bg-[#8F6E47] hover:bg-[#785B38] px-3.5 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isBulkUpdating && <Loader2 size={13} className="animate-spin" />}
              Apply
            </button>

            <ActionMenu
              ariaLabel="Print documents for selected orders"
              buttonClassName="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg text-sm font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              trigger={
                <>
                  {busyDocAction ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                  <span>Print docs</span>
                  <ChevronDown size={14} />
                </>
              }
              items={[
                {
                  section: 'Courier PDFs (Shiprocket)',
                  label: 'Shipping labels',
                  icon: <Printer size={14} />,
                  disabled: busyDocAction !== null,
                  onClick: () => handleBulkShiprocketDoc('label'),
                },
                {
                  section: 'Courier PDFs (Shiprocket)',
                  label: 'Courier invoices',
                  icon: <FileText size={14} />,
                  disabled: busyDocAction !== null,
                  onClick: () => handleBulkShiprocketDoc('invoice'),
                },
                {
                  section: 'Courier PDFs (Shiprocket)',
                  label: 'Pickup manifest',
                  icon: <ClipboardList size={14} />,
                  disabled: busyDocAction !== null,
                  onClick: () => handleBulkShiprocketDoc('manifest'),
                },
                {
                  section: 'Local delivery (A4)',
                  label: 'Tax invoices',
                  icon: <FileText size={14} />,
                  disabled: busyDocAction !== null,
                  onClick: () =>
                    triggerLocalPrint(
                      orders.filter((o) => selectedOrders.has(o.id)),
                      'invoice',
                      { filterToAllowlist: true }
                    ),
                },
                {
                  section: 'Local delivery (A4)',
                  label: 'Delivery slips',
                  icon: <Tag size={14} />,
                  disabled: busyDocAction !== null,
                  onClick: () =>
                    triggerLocalPrint(
                      orders.filter((o) => selectedOrders.has(o.id)),
                      'label',
                      { filterToAllowlist: true }
                    ),
                },
                {
                  section: 'Local delivery (A4)',
                  label: 'Dispatch sheet',
                  icon: <ClipboardList size={14} />,
                  disabled: busyDocAction !== null,
                  onClick: () =>
                    triggerLocalPrint(
                      orders.filter((o) => selectedOrders.has(o.id)),
                      'dispatch',
                      { filterToAllowlist: true }
                    ),
                },
              ]}
            />

            <button
              type="button"
              onClick={() => setSelectedOrders(new Set())}
              className="text-white/70 hover:text-white text-sm px-2 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Orders List */}
      <AdminCard>
        {paginatedOrders.length === 0 ? (
          <AdminEmptyState
            icon={<ShoppingBag size={20} />}
            title="No orders found"
            description="Try a different tab, search term, or date range."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm" suppressHydrationWarning>
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B]">
                    <th className="px-4 py-3 w-10">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="p-0.5 rounded hover:bg-[#E8E2DA]/60 cursor-pointer"
                        aria-label="Select all orders on page"
                      >
                        {selectedOrders.size === paginatedOrders.length && paginatedOrders.length > 0 ? (
                          <CheckSquare size={16} className="text-[#8F6E47]" />
                        ) : (
                          <Square size={16} className="text-[#9C948A]" />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Delivery</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2DA]">
                  {paginatedOrders.map((order) => {
                    const isLocal = isLocalPincode(order);
                    const isSelected = selectedOrders.has(order.id);
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedOrderId === order.id
                            ? 'bg-[#F5EFE6]/50'
                            : 'hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <td
                          className="px-4 py-3.5"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectOrder(order.id);
                          }}
                        >
                          <button
                            type="button"
                            className="p-0.5 rounded hover:bg-[#E8E2DA]/60 cursor-pointer"
                            aria-label={`Select order ${order.id.slice(0, 8)}`}
                          >
                            {isSelected ? (
                              <CheckSquare size={16} className="text-[#8F6E47]" />
                            ) : (
                              <Square size={16} className="text-[#9C948A]" />
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-xs font-semibold text-[#1C1917] block">
                            #{order.id.slice(0, 8)}
                          </span>
                          <span className="text-xs text-[#68625B]">{order.date}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-medium text-[#1C1917] block">{order.customerName}</span>
                          <span className="text-xs text-[#68625B]">{order.customerEmail}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-xs text-[#57534E]">
                            {isLocal ? 'Local (Mumbai)' : 'Courier'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <OrderStatusBadge status={order.status} />
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#1C1917] tabular-nums">
                          {formatPrice(order.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <ul className="md:hidden divide-y divide-[#E8E2DA]">
              {paginatedOrders.map((order) => (
                <li
                  key={order.id}
                  onClick={() => setSelectedOrderId(order.id)}
                  className="px-4 py-3.5 active:bg-[#F5F3EF] cursor-pointer space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-[#1C1917] truncate">
                        {order.customerName}
                      </p>
                      <p className="text-xs text-[#68625B] mt-0.5">
                        <span className="font-mono">#{order.id.slice(0, 8)}</span> · {order.date}
                      </p>
                    </div>
                    <span className="font-semibold text-sm text-[#1C1917] shrink-0 tabular-nums">
                      {formatPrice(order.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <OrderStatusBadge status={order.status} />
                    <span className="text-xs text-[#68625B]">
                      {isLocalPincode(order) ? 'Local delivery' : 'Courier'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {/* Pagination */}
        {filteredOrders.length > pageSize && (
          <div className="px-4 py-3 bg-[#FAF9F7] border-t border-[#E8E2DA] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#68625B]">
            <span>
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredOrders.length)} of {filteredOrders.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-[#1C1917] font-medium hover:bg-[#F5F3EF] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="px-2 font-medium text-[#1C1917]">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-[#1C1917] font-medium hover:bg-[#F5F3EF] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </AdminCard>

      {printJob?.mode === 'invoice' && (
        <InvoicePrintView orders={printJob.orders} sellerSettings={sellerGstSettings} forceShow />
      )}
      {printJob?.mode === 'label' && (
        <LocalDeliveryLabelsPrintView orders={printJob.orders} sellerSettings={sellerGstSettings} />
      )}
      {printJob?.mode === 'dispatch' && (
        <LocalDispatchSheetPrintView orders={printJob.orders} sellerSettings={sellerGstSettings} />
      )}
    </div>
  );
}
