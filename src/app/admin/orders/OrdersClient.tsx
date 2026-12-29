'use client';

import React, { useState } from 'react';
import OrdersTab from '../tabs/OrdersTab';
import { updateOrderStatusAdmin } from '@/app/actions/adminActions';
import { resendOrderWhatsApp } from '@/app/actions/whatsappActions';

interface AdminOrder {
  id: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  status: 'pending' | 'payment_verifying' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'failed';
  date: string;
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
  items?: Array<{ name: string; quantity: number; unitPrice: number; image?: string }>;
}

export default function OrdersClient({ initialOrders }: { initialOrders: AdminOrder[] }) {
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const handleOrderStatus = async (
    orderId: string,
    status: any,
    shippingMeta?: { courierName?: string; trackingNumber?: string; trackingUrl?: string }
  ) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await updateOrderStatusAdmin(orderId, status, shippingMeta);
      if (res.error) {
        alert(`Failed to update order status: ${res.error}`);
      } else {
        setOrders(prev =>
          prev.map(o =>
            o.id === orderId
              ? {
                  ...o,
                  status,
                  courierName: shippingMeta?.courierName ?? o.courierName,
                  trackingNumber: shippingMeta?.trackingNumber ?? o.trackingNumber,
                  trackingUrl: shippingMeta?.trackingUrl ?? o.trackingUrl,
                }
              : o
          )
        );
      }
    } catch (err) {
      console.error('Error updating order status:', err);
      alert('An error occurred while updating order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleResendWhatsApp = async (
    orderId: string,
    eventType: 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'failed'
  ) => {
    const res = await resendOrderWhatsApp(orderId, eventType);
    if (res.error) {
      alert(`WhatsApp resend failed: ${res.error}`);
      return;
    }
    setOrders(prev =>
      prev.map(o =>
        o.id === orderId ? { ...o, whatsappStatus: res.status || 'sent' } : o
      )
    );
    alert(`WhatsApp notification processed (${res.status}).`);
  };

  return (
    <div suppressHydrationWarning>
      <OrdersTab
        orders={orders}
        updatingOrderId={updatingOrderId}
        handleOrderStatus={handleOrderStatus}
        handleResendWhatsApp={handleResendWhatsApp}
      />
    </div>
  );
}
