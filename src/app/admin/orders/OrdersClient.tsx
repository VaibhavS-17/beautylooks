'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import OrdersTab from '../tabs/OrdersTab';
import { SelfDeliveryPincodeManager } from '@/components/admin/SelfDeliveryPincodeManager';
import { updateOrderStatusAdmin } from '@/app/actions/adminActions';
// WhatsApp automation temporarily disabled — re-enable later
// import { resendOrderWhatsApp } from '@/app/actions/whatsappActions';
import { ORDER_STATUS_LABELS, type OrderStatus } from '@/lib/orderStatus';
import type { SellerGstSettings } from '@/lib/invoice/gst';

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
  upiUtr?: string | null;
  utrStatus?: 'pending' | 'approved' | 'rejected' | null;
  utrVerifiedAt?: string | null;
  items?: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    hsnCode?: string | null;
    gstRate?: number | null;
    image?: string;
  }>;
}

export interface OrderStatusUpdateResult {
  success: boolean;
  error?: string;
  warning?: string;
  stockRestored?: boolean;
}

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function OrdersClient({
  initialOrders,
  initialSelfFulfilPincodes = [],
  initialSelfFulfilEta = '1-2 business days',
  sellerGstSettings,
}: {
  initialOrders: AdminOrder[];
  initialSelfFulfilPincodes?: string[];
  initialSelfFulfilEta?: string;
  sellerGstSettings?: SellerGstSettings;
}) {
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [selfFulfilPincodes, setSelfFulfilPincodes] = useState<string[]>(initialSelfFulfilPincodes);
  const [selfFulfilEta, setSelfFulfilEta] = useState<string>(initialSelfFulfilEta);

  const handleOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    shippingMeta?: { courierName?: string; trackingNumber?: string; trackingUrl?: string },
    options?: { silent?: boolean }
  ): Promise<OrderStatusUpdateResult> => {
    setUpdatingOrderId(orderId);
    try {
      const res = await updateOrderStatusAdmin(orderId, status, shippingMeta);
      if (!res.success) {
        if (!options?.silent) {
          toast.error(`Failed to update order status: ${res.error}`);
        }
        return { success: false, error: res.error };
      }

      const formattedFailedAt = res.failedAt ? formatTimestamp(res.failedAt) : undefined;
      setOrders(prev =>
        prev.map(o =>
          o.id === orderId
            ? {
                ...o,
                status,
                courierName: shippingMeta?.courierName ?? o.courierName,
                trackingNumber: shippingMeta?.trackingNumber ?? o.trackingNumber,
                trackingUrl: shippingMeta?.trackingUrl ?? o.trackingUrl,
                ...(formattedFailedAt ? { failedAt: formattedFailedAt } : {}),
              }
            : o
        )
      );

      if (!options?.silent) {
        if (res.warning) {
          toast.error(res.warning, { duration: 6000 });
        } else {
          const suffix = res.stockRestored ? ' (stock restored)' : '';
          toast.success(`Order #${orderId.slice(0, 8)} marked ${ORDER_STATUS_LABELS[status]}${suffix}`);
        }
      }

      return {
        success: true,
        warning: res.warning,
        stockRestored: res.stockRestored,
      };
    } catch (err) {
      console.error('Error updating order status:', err);
      const message = 'An error occurred while updating order status.';
      if (!options?.silent) {
        toast.error(message);
      }
      return { success: false, error: message };
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // WhatsApp automation temporarily disabled — re-enable later
  /*
  const handleResendWhatsApp = async (
    orderId: string,
    eventType: 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'failed'
  ) => {
    const res = await resendOrderWhatsApp(orderId, eventType);
    if (res.error) {
      toast.error(`WhatsApp resend failed: ${res.error}`);
      return;
    }
    setOrders(prev =>
      prev.map(o =>
        o.id === orderId ? { ...o, whatsappStatus: res.status || 'sent' } : o
      )
    );
    toast.success(`WhatsApp notification processed (${res.status}).`);
  };
  */

  return (
    <div suppressHydrationWarning className="space-y-4">
      <SelfDeliveryPincodeManager
        pincodes={selfFulfilPincodes}
        eta={selfFulfilEta}
        onUpdated={(nextPincodes, nextEta) => {
          setSelfFulfilPincodes(nextPincodes);
          setSelfFulfilEta(nextEta);
        }}
      />
      <OrdersTab
        orders={orders}
        updatingOrderId={updatingOrderId}
        handleOrderStatus={handleOrderStatus}
        // handleResendWhatsApp={handleResendWhatsApp}
        selfFulfilPincodes={selfFulfilPincodes}
        sellerGstSettings={sellerGstSettings}
      />
    </div>
  );
}
