'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import {
  formatIndianPhoneDisplay,
  formatShortOrderId,
  resolveSellerGstSettings,
  type RawSiteSettingsGst,
  type SellerGstSettings,
} from '@/lib/invoice/gst';

const emptySubscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

export interface LocalDeliveryPrintOrder {
  id: string;
  invoiceNumber?: string | null;
  customerName: string;
  customerPhone?: string | null;
  totalAmount: number;
  shippingAddress?: Record<string, any> | null;
  itemCount: number;
  itemsSummary?: string;
  riderNote?: string | null;
}

function getAddressFields(order: LocalDeliveryPrintOrder) {
  const addr = order.shippingAddress || {};
  const fullName =
    addr.fullName || addr.full_name || addr.name || order.customerName || 'Customer';
  const line1 = addr.line1 || addr.addressLine1 || addr.address_line1 || '';
  const line2 = addr.line2 || addr.addressLine2 || addr.address_line2 || '';
  const city = addr.city || 'Mumbai';
  const state = addr.state || 'Maharashtra';
  const pincode = String(addr.pincode || addr.zip || addr.postalCode || '').trim();
  const rawPhone =
    addr.phone || addr.phoneNumber || addr.contactNumber || addr.mobile || order.customerPhone || '';
  const phone = String(rawPhone || '').trim();
  return { fullName, line1, line2, city, state, pincode, phone };
}

const SHARED_PRINT_STYLES = `
  @media print {
    @page {
      size: A4 portrait;
      margin: 8mm;
    }
    html, body {
      background: white !important;
      color: #1A1A1A !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      overflow: visible !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body > *:not(.bl-print-portal) {
      display: none !important;
    }
    body * {
      visibility: hidden !important;
    }
    .bl-print-portal, .bl-print-portal * {
      visibility: visible !important;
    }
    .bl-print-portal {
      display: block !important;
      position: relative !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      background: white !important;
    }
  }
  .bl-print-portal {
    display: none;
  }
`;

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * A4 4-up (2x2 grid) Local Mumbai delivery labels with dashed cut borders.
 * Shows Trade Name only — no legal name, no bank/IFSC details.
 */
export function LocalDeliveryLabelsPrintView({
  orders,
  sellerSettings,
}: {
  orders: LocalDeliveryPrintOrder[];
  sellerSettings?: SellerGstSettings | RawSiteSettingsGst | null;
}) {
  const mounted = React.useSyncExternalStore(emptySubscribe, getSnapshot, getServerSnapshot);
  if (!mounted || typeof document === 'undefined' || orders.length === 0) return null;

  const seller = resolveSellerGstSettings(sellerSettings);
  const formattedSellerPhone = formatIndianPhoneDisplay(seller.businessPhone);
  const pages = chunkArray(orders, 4);

  return createPortal(
    <>
      <style>{SHARED_PRINT_STYLES}</style>
      <div className="bl-print-portal">
        {pages.map((pageOrders, pageIdx) => (
          <div
            key={`label-page-${pageIdx}`}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6mm',
              alignItems: 'stretch',
              pageBreakAfter: pageIdx === pages.length - 1 ? 'auto' : 'always',
              breakAfter: pageIdx === pages.length - 1 ? 'auto' : 'page',
            }}
          >
            {pageOrders.map((order) => {
              const addr = getAddressFields(order);
              const invLabel = order.invoiceNumber || formatShortOrderId(order.id);
              const displayOrderId = formatShortOrderId(order.id);
              const formattedPhone = formatIndianPhoneDisplay(addr.phone);
              return (
                <div
                  key={order.id}
                  style={{
                    border: '1.5px dashed #444',
                    borderRadius: '6px',
                    padding: '5mm',
                    minHeight: '132mm',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    background: '#fff',
                    boxSizing: 'border-box',
                  }}
                >
                  <div>
                    {/* Top Banner */}
                    <div className="flex items-start justify-between border-b-2 border-[#1A1A1A] pb-2 mb-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A]">
                          {seller.tradeName}
                        </p>
                        <p className="text-[9px] text-[#555] uppercase tracking-wider">
                          Local Mumbai Delivery
                        </p>
                      </div>
                      <span className="border-2 border-[#1A1A1A] bg-[#1A1A1A] text-white text-[10px] font-bold uppercase px-2 py-0.5 rounded">
                        PREPAID
                      </span>
                    </div>

                    {/* Deliver To */}
                    <div className="mb-3">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-[#666] mb-1">
                        Deliver To:
                      </p>
                      <p className="text-[15px] font-bold leading-tight text-[#1A1A1A] capitalize">
                        {addr.fullName}
                      </p>
                      <div className="text-[11.5px] leading-snug text-[#222] mt-1.5 space-y-0.5">
                        {addr.line1 && <p>{addr.line1}</p>}
                        {addr.line2 && <p>{addr.line2}</p>}
                        <p className="font-semibold">
                          {[addr.city, addr.state].filter(Boolean).join(', ')}
                          {addr.pincode ? ` - ${addr.pincode}` : ''}
                        </p>
                      </div>
                      {formattedPhone && (
                        <p className="text-[13px] font-bold text-[#1A1A1A] mt-2 font-mono">
                          Ph: {formattedPhone}
                        </p>
                      )}
                    </div>

                    {/* Order Metadata */}
                    <div className="border border-[#D4D0C8] rounded p-2 text-[10px] space-y-0.5 bg-[#FAF9F6]">
                      <div className="flex justify-between">
                        <span className="text-[#555]">Order ID:</span>
                        <span className="font-mono font-bold">{displayOrderId}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#555]">Invoice No:</span>
                        <span className="font-mono font-semibold">{invLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#555]">Items:</span>
                        <span className="font-semibold">
                          {order.itemCount} pc{order.itemCount !== 1 ? 's' : ''}
                        </span>
                      </div>
                      {order.riderNote && (
                        <p className="pt-1 border-t border-[#E5E2DC] text-[#1A1A1A]">
                          <span className="font-bold">Note:</span> {order.riderNote}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Sender Return Address */}
                  <div className="border-t border-[#CCC] pt-2 mt-3 text-[8.5px] leading-snug text-[#444]">
                    <p className="font-bold text-[#1A1A1A] uppercase">
                      From: {seller.tradeName}
                    </p>
                    <p>{seller.businessAddress}</p>
                    {formattedSellerPhone && <p>Ph: {formattedSellerPhone}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>,
    document.body
  );
}

/**
 * A4 printable handover sheet for local Mumbai riders covering multiple selected orders.
 */
export function LocalDispatchSheetPrintView({
  orders,
  sellerSettings,
}: {
  orders: LocalDeliveryPrintOrder[];
  sellerSettings?: SellerGstSettings | RawSiteSettingsGst | null;
}) {
  const mounted = React.useSyncExternalStore(emptySubscribe, getSnapshot, getServerSnapshot);
  if (!mounted || typeof document === 'undefined' || orders.length === 0) return null;

  const seller = resolveSellerGstSettings(sellerSettings);
  const totalItems = orders.reduce((sum, o) => sum + (o.itemCount || 0), 0);
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return createPortal(
    <>
      <style>{SHARED_PRINT_STYLES}</style>
      <div className="bl-print-portal bg-white text-[#1A1A1A] text-left">
        <div className="flex justify-between items-start border-b-2 border-[#1A1A1A] pb-2.5 mb-3">
          <div>
            <h1 className="text-lg font-bold uppercase tracking-wide">{seller.tradeName}</h1>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7B2F]">
              Local Mumbai Rider Dispatch Sheet
            </p>
          </div>
          <div className="text-right text-[10.5px]">
            <p>
              <span className="text-[#555]">Date:</span>{' '}
              <span className="font-semibold">{todayLabel}</span>
            </p>
            <p>
              <span className="text-[#555]">Orders:</span>{' '}
              <span className="font-bold">{orders.length}</span>
              <span className="mx-1.5 text-[#999]">|</span>
              <span className="text-[#555]">Total Items:</span>{' '}
              <span className="font-bold">{totalItems}</span>
            </p>
          </div>
        </div>

        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="bg-[#F4F2EE] border-y border-[#1A1A1A] uppercase text-[9px]">
              <th className="py-1.5 px-1.5 text-center w-6">#</th>
              <th className="py-1.5 px-1.5 text-left w-28">Order / Inv #</th>
              <th className="py-1.5 px-1.5 text-left w-32">Customer &amp; Phone</th>
              <th className="py-1.5 px-1.5 text-left">Delivery Address &amp; Pincode</th>
              <th className="py-1.5 px-1 text-center w-10">Qty</th>
              <th className="py-1.5 px-1.5 text-left w-24">Note</th>
              <th className="py-1.5 px-1.5 text-center w-36">Delivered / Sign</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D4D0C8] border-b border-[#1A1A1A]">
            {orders.map((order, idx) => {
              const addr = getAddressFields(order);
              const formattedPhone = formatIndianPhoneDisplay(addr.phone);
              return (
                <tr key={order.id} style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  <td className="py-2.5 px-1.5 text-center font-semibold">{idx + 1}</td>
                  <td className="py-2.5 px-1.5 font-mono text-[9.5px]">
                    <div className="font-bold">{formatShortOrderId(order.id)}</div>
                    <div className="text-[#555]">{order.invoiceNumber || '—'}</div>
                  </td>
                  <td className="py-2.5 px-1.5">
                    <div className="font-bold text-[#1A1A1A] capitalize">{addr.fullName}</div>
                    {formattedPhone && (
                      <div className="font-mono text-[9.5px] text-[#333]">{formattedPhone}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-1.5 leading-snug">
                    {[addr.line1, addr.line2, addr.city].filter(Boolean).join(', ')}
                    {addr.pincode ? (
                      <span className="font-mono font-bold"> - {addr.pincode}</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-1 text-center font-semibold">{order.itemCount}</td>
                  <td className="py-2.5 px-1.5 text-[9.5px] text-[#444]">{order.riderNote || ''}</td>
                  <td className="py-2.5 px-1.5 text-center">
                    <div className="inline-flex items-center gap-2 w-full justify-center">
                      <span
                        style={{
                          display: 'inline-block',
                          width: '11px',
                          height: '11px',
                          flexShrink: 0,
                          border: '1px solid #1A1A1A',
                        }}
                      />
                      <span
                        style={{
                          display: 'inline-block',
                          flex: 1,
                          minWidth: '20mm',
                          borderBottom: '1px solid #555',
                          height: '14px',
                        }}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="grid grid-cols-3 gap-6 mt-8 pt-3 text-[10px]">
          <div className="border-t border-[#444] pt-1 text-[#555]">Rider Name</div>
          <div className="border-t border-[#444] pt-1 text-[#555]">Dispatch Date / Time</div>
          <div className="border-t border-[#444] pt-1 text-[#555]">Rider Signature</div>
        </div>
      </div>
    </>,
    document.body
  );
}
