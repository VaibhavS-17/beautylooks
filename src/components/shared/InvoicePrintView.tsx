'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/lib/store';
import { Printer } from 'lucide-react';
import {
  amountInWordsINR,
  computeInvoiceTotals,
  formatIndianPhoneDisplay,
  formatShortOrderId,
  resolveSellerGstSettings,
  type RawSiteSettingsGst,
  type SellerGstSettings,
} from '@/lib/invoice/gst';

const emptySubscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

const CONFIRMED_STATUSES = new Set(['confirmed', 'shipped', 'out_for_delivery', 'delivered']);

export interface PrintableInvoiceItem {
  name: string;
  quantity: number;
  unitPrice: number;
  hsnCode?: string | null;
  gstRate?: number | null;
  image?: string;
}

export interface PrintableInvoiceOrder {
  id: string;
  status?: string;
  createdAt?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  totalAmount: number;
  shippingFee?: number;
  paymentId?: string | null;
  shippingAddress?: Record<string, any> | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  items: PrintableInvoiceItem[];
}

function formatINR2(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatInvoiceDate(value?: string | null): string {
  if (!value) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function normalizeToPrintableOrder(order: any): PrintableInvoiceOrder {
  if (!order) {
    return { id: '', totalAmount: 0, items: [] };
  }

  // Already normalized PrintableInvoiceOrder shape (from Admin)
  if (Array.isArray(order.items) && !Array.isArray(order.order_items)) {
    return {
      id: String(order.id || ''),
      status: order.status,
      createdAt: order.createdAt ?? order.created_at ?? order.date ?? null,
      invoiceNumber: order.invoiceNumber ?? order.invoice_number ?? null,
      invoiceDate: order.invoiceDate ?? order.invoice_date ?? null,
      totalAmount: Number(order.totalAmount ?? order.amount ?? order.total_amount ?? 0),
      shippingFee: order.shippingFee,
      paymentId: order.paymentId ?? order.razorpayPaymentId ?? order.razorpay_payment_id ?? null,
      shippingAddress: order.shippingAddress ?? order.shipping_address ?? {},
      customerName: order.customerName ?? null,
      customerEmail: order.customerEmail ?? null,
      customerPhone: order.customerPhone ?? null,
      items: order.items.map((item: any) => ({
        name: String(item.name || item.products?.name || 'Product'),
        quantity: Number(item.quantity) || 1,
        unitPrice: Number(item.unitPrice ?? item.unit_price ?? 0),
        hsnCode: item.hsnCode ?? item.hsn_code ?? item.products?.hsn_code ?? null,
        gstRate: item.gstRate ?? item.gst_rate ?? item.products?.gst_rate ?? null,
        image: item.image ?? item.products?.images?.[0],
      })),
    };
  }

  // Raw Supabase order row (from /account/orders/[orderId])
  const items: PrintableInvoiceItem[] = (order.order_items || []).map((item: any) => {
    const prod = Array.isArray(item.products) ? item.products[0] : item.products;
    return {
      name: String(prod?.name || 'Product'),
      quantity: Number(item.quantity) || 1,
      unitPrice: Number(item.unit_price) || 0,
      hsnCode: prod?.hsn_code ?? null,
      gstRate: prod?.gst_rate !== null && prod?.gst_rate !== undefined ? Number(prod.gst_rate) : null,
      image: Array.isArray(prod?.images) ? prod.images[0] : undefined,
    };
  });

  return {
    id: String(order.id || ''),
    status: order.status,
    createdAt: order.created_at ?? null,
    invoiceNumber: order.invoice_number ?? null,
    invoiceDate: order.invoice_date ?? null,
    totalAmount: Number(order.total_amount ?? 0),
    paymentId: order.razorpay_payment_id ?? null,
    shippingAddress: order.shipping_address ?? order.shippingAddress ?? {},
    customerName: order.customerName ?? order.profiles?.full_name ?? order.user?.full_name ?? null,
    customerEmail: order.customerEmail ?? order.user?.email ?? null,
    customerPhone: order.profiles?.phone ?? null,
    items,
  };
}

function TaxInvoiceSheet({
  order,
  seller,
  isLast,
}: {
  order: PrintableInvoiceOrder;
  seller: SellerGstSettings;
  isLast: boolean;
}) {
  const addr = order.shippingAddress || {};
  const fullName =
    addr.fullName || addr.full_name || addr.name || order.customerName || 'Customer';
  const line1 = addr.line1 || addr.addressLine1 || addr.address_line1 || '';
  const line2 = addr.line2 || addr.addressLine2 || addr.address_line2 || '';
  const city = addr.city || '';
  const state = addr.state || '';
  const pincode = addr.pincode || addr.zip || addr.postalCode || '';
  const phoneRaw =
    addr.phone || addr.phoneNumber || addr.contactNumber || addr.mobile || order.customerPhone || '';
  const phone = String(phoneRaw || '').trim();
  const email = addr.email || (order.customerEmail && order.customerEmail.includes('@') ? order.customerEmail : '');

  const totals = computeInvoiceTotals({
    items: order.items.map((item) => ({
      name: item.name,
      unitPriceInclusive: item.unitPrice,
      quantity: item.quantity,
      gstRate: item.gstRate,
      hsnCode: item.hsnCode,
      image: item.image,
    })),
    shippingFee: order.shippingFee,
    orderTotal: order.totalAmount,
    sellerSettings: seller,
    buyerState: state,
  });

  const isIntra = totals.placeOfSupply.isIntraState;
  const hasDiscount = totals.discountAmount > 0;
  const invoiceDateLabel = formatInvoiceDate(order.invoiceDate || order.createdAt);
  const displayInvoiceNo = order.invoiceNumber || formatShortOrderId(order.id);
  const displayOrderId = formatShortOrderId(order.id);
  const formattedSellerPhone = formatIndianPhoneDisplay(seller.businessPhone);
  const formattedBuyerPhone = formatIndianPhoneDisplay(phone);

  return (
    <div
      className="bl-invoice-page bg-white text-[#1A1A1A] text-left"
      style={{
        pageBreakAfter: isLast ? 'auto' : 'always',
        breakAfter: isLast ? 'auto' : 'page',
      }}
    >
      {/* Header: Trade Name Only (no legal name or bank details) */}
      <div className="flex justify-between items-start gap-4 border-b-2 border-[#1A1A1A] pb-3 mb-3">
        <div className="max-w-[70%]">
          <h1 className="text-xl font-bold tracking-wide text-[#1A1A1A] uppercase">
            {seller.tradeName}
          </h1>
          <p className="text-[11px] leading-snug text-[#444] mt-1">{seller.businessAddress}</p>
          <p className="text-[11px] text-[#1A1A1A] mt-1">
            <span className="font-semibold">GSTIN:</span>{' '}
            <span className="font-mono font-semibold">{seller.gstin}</span>
            <span className="mx-2 text-[#999]">|</span>
            <span className="font-semibold">State:</span> {seller.sellerState} ({seller.sellerStateCode})
          </p>
          <p className="text-[10.5px] text-[#555] mt-0.5">
            {formattedSellerPhone ? `Ph: ${formattedSellerPhone}  |  ` : ''}
            {seller.businessEmail}
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="inline-block border border-[#1A1A1A] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-widest mb-1.5">
            Tax Invoice
          </div>
          <p className="text-[10px] text-[#555]">Original for Recipient</p>
          <p className="text-[11px] mt-1">
            <span className="text-[#555]">Invoice No:</span>{' '}
            <span className="font-mono font-bold text-[#1A1A1A]">{displayInvoiceNo}</span>
          </p>
          <p className="text-[11px]">
            <span className="text-[#555]">Invoice Date:</span>{' '}
            <span className="font-medium text-[#1A1A1A]">{invoiceDateLabel}</span>
          </p>
        </div>
      </div>

      {/* Order Meta + Rule 46 Fields */}
      <div className="grid grid-cols-2 gap-3 border border-[#D4D0C8] rounded p-2.5 mb-3 text-[11px]">
        <div className="space-y-0.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A7B2F] mb-1">
            Bill To / Ship To
          </p>
          <p className="font-bold text-[#1A1A1A] capitalize">{fullName}</p>
          {line1 && <p className="text-[#333] leading-snug">{line1}</p>}
          {line2 && <p className="text-[#333] leading-snug">{line2}</p>}
          {(city || state || pincode) && (
            <p className="text-[#333]">{[city, state, pincode].filter(Boolean).join(', ')}</p>
          )}
          {formattedBuyerPhone && <p className="text-[#333]">Phone: {formattedBuyerPhone}</p>}
          {email && <p className="text-[#555] text-[10px]">{email}</p>}
        </div>

        <div className="border-l border-[#E5E2DC] pl-3 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A7B2F] mb-1">
            Invoice Details
          </p>
          <div className="flex justify-between gap-2">
            <span className="text-[#555]">Order ID:</span>
            <span className="font-mono font-medium">{displayOrderId}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#555]">Place of Supply:</span>
            <span className="font-medium text-right">{totals.placeOfSupply.label}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#555]">Reverse Charge:</span>
            <span className="font-medium">No</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#555]">Payment Mode:</span>
            <span className="font-medium">Prepaid (Online)</span>
          </div>
          {order.paymentId && (
            <div className="flex justify-between gap-2">
              <span className="text-[#555]">Payment Ref:</span>
              <span className="font-mono text-[10px]">{order.paymentId}</span>
            </div>
          )}
        </div>
      </div>

      {/* Line Items Table */}
      <table className="w-full border-collapse text-[10.5px] mb-3">
        <thead>
          <tr className="bg-[#F4F2EE] border-y border-[#1A1A1A] text-[#1A1A1A] uppercase text-[9.5px] tracking-wide">
            <th className="py-1.5 px-1.5 text-center w-6">#</th>
            <th className="py-1.5 px-1.5 text-left">Description of Goods</th>
            <th className="py-1.5 px-1.5 text-center w-14">HSN/SAC</th>
            <th className="py-1.5 px-1 text-center w-9">Qty</th>
            <th className="py-1.5 px-1.5 text-right w-16">Rate</th>
            {hasDiscount && <th className="py-1.5 px-1.5 text-right w-14">Disc.</th>}
            <th className="py-1.5 px-1.5 text-right w-16">Taxable</th>
            {isIntra ? (
              <>
                <th className="py-1.5 px-1.5 text-right w-20">CGST</th>
                <th className="py-1.5 px-1.5 text-right w-20">SGST</th>
              </>
            ) : (
              <th className="py-1.5 px-1.5 text-right w-24">IGST</th>
            )}
            <th className="py-1.5 px-1.5 text-right w-18">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5E2DC] border-b border-[#1A1A1A]">
          {totals.lines.map((line, idx) => (
            <tr key={`${line.name}-${idx}`}>
              <td className="py-1.5 px-1.5 text-center text-[#555]">{idx + 1}</td>
              <td className="py-1.5 px-1.5 font-medium text-[#1A1A1A]">{line.name}</td>
              <td className="py-1.5 px-1.5 text-center font-mono text-[10px]">{line.hsnCode}</td>
              <td className="py-1.5 px-1 text-center">{line.quantity}</td>
              <td className="py-1.5 px-1.5 text-right">{formatINR2(line.unitPriceInclusive)}</td>
              {hasDiscount && (
                <td className="py-1.5 px-1.5 text-right text-[#555]">
                  {line.discountAmount > 0 ? `-${formatINR2(line.discountAmount)}` : '—'}
                </td>
              )}
              <td className="py-1.5 px-1.5 text-right">{formatINR2(line.taxableValue)}</td>
              {isIntra ? (
                <>
                  <td className="py-1.5 px-1.5 text-right">
                    {formatINR2(line.cgstAmount)}
                    <span className="block text-[8.5px] text-[#666]">@{line.cgstRate}%</span>
                  </td>
                  <td className="py-1.5 px-1.5 text-right">
                    {formatINR2(line.sgstAmount)}
                    <span className="block text-[8.5px] text-[#666]">@{line.sgstRate}%</span>
                  </td>
                </>
              ) : (
                <td className="py-1.5 px-1.5 text-right">
                  {formatINR2(line.igstAmount)}
                  <span className="block text-[8.5px] text-[#666]">@{line.igstRate}%</span>
                </td>
              )}
              <td className="py-1.5 px-1.5 text-right font-semibold">{formatINR2(line.lineTotal)}</td>
            </tr>
          ))}

          {totals.shippingBreakdown && (
            <tr>
              <td className="py-1.5 px-1.5 text-center text-[#555]">{totals.lines.length + 1}</td>
              <td className="py-1.5 px-1.5 font-medium text-[#1A1A1A]">Shipping &amp; Handling</td>
              <td className="py-1.5 px-1.5 text-center font-mono text-[10px]">
                {totals.shippingBreakdown.hsnCode}
              </td>
              <td className="py-1.5 px-1 text-center">1</td>
              <td className="py-1.5 px-1.5 text-right">
                {formatINR2(totals.shippingBreakdown.unitPriceInclusive)}
              </td>
              {hasDiscount && <td className="py-1.5 px-1.5 text-right text-[#555]">—</td>}
              <td className="py-1.5 px-1.5 text-right">
                {formatINR2(totals.shippingBreakdown.taxableValue)}
              </td>
              {isIntra ? (
                <>
                  <td className="py-1.5 px-1.5 text-right">
                    {formatINR2(totals.shippingBreakdown.cgstAmount)}
                    <span className="block text-[8.5px] text-[#666]">
                      @{totals.shippingBreakdown.cgstRate}%
                    </span>
                  </td>
                  <td className="py-1.5 px-1.5 text-right">
                    {formatINR2(totals.shippingBreakdown.sgstAmount)}
                    <span className="block text-[8.5px] text-[#666]">
                      @{totals.shippingBreakdown.sgstRate}%
                    </span>
                  </td>
                </>
              ) : (
                <td className="py-1.5 px-1.5 text-right">
                  {formatINR2(totals.shippingBreakdown.igstAmount)}
                  <span className="block text-[8.5px] text-[#666]">
                    @{totals.shippingBreakdown.igstRate}%
                  </span>
                </td>
              )}
              <td className="py-1.5 px-1.5 text-right font-semibold">
                {formatINR2(totals.shippingBreakdown.lineTotal)}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* HSN Summary + Totals */}
      <div className="grid grid-cols-12 gap-3 mb-3 items-stretch">
        <div className="col-span-7 flex flex-col justify-between gap-2 h-full">
          <table className="w-full border-collapse text-[9.5px] border border-[#D4D0C8]">
            <thead>
              <tr className="bg-[#F4F2EE] border-b border-[#D4D0C8] uppercase">
                <th className="py-1 px-1.5 text-left">HSN/SAC</th>
                <th className="py-1 px-1.5 text-right">Taxable</th>
                <th className="py-1 px-1 text-center">GST %</th>
                {isIntra ? (
                  <>
                    <th className="py-1 px-1.5 text-right">CGST</th>
                    <th className="py-1 px-1.5 text-right">SGST</th>
                  </>
                ) : (
                  <th className="py-1 px-1.5 text-right">IGST</th>
                )}
                <th className="py-1 px-1.5 text-right">Total Tax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC]">
              {totals.hsnSummary.map((row) => (
                <tr key={`${row.hsnCode}-${row.gstRate}`}>
                  <td className="py-1 px-1.5 font-mono">{row.hsnCode}</td>
                  <td className="py-1 px-1.5 text-right">{formatINR2(row.taxableValue)}</td>
                  <td className="py-1 px-1 text-center">{row.gstRate}%</td>
                  {isIntra ? (
                    <>
                      <td className="py-1 px-1.5 text-right">{formatINR2(row.cgstAmount)}</td>
                      <td className="py-1 px-1.5 text-right">{formatINR2(row.sgstAmount)}</td>
                    </>
                  ) : (
                    <td className="py-1 px-1.5 text-right">{formatINR2(row.igstAmount)}</td>
                  )}
                  <td className="py-1 px-1.5 text-right font-medium">{formatINR2(row.totalTax)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border border-[#D4D0C8] rounded p-2 text-[10px]">
            <span className="font-semibold uppercase text-[#555] block text-[9px]">
              Amount Chargeable (in words)
            </span>
            <span className="font-semibold text-[#1A1A1A]">
              {amountInWordsINR(totals.grandTotal)}
            </span>
          </div>
        </div>

        <div className="col-span-5 border border-[#D4D0C8] rounded p-2.5 text-[10.5px] flex flex-col justify-between h-full">
          <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-[#555]">Items Subtotal (Incl. GST)</span>
            <span>{formatINR2(totals.rawItemsSubtotal)}</span>
          </div>
          {hasDiscount && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span>-{formatINR2(totals.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#555]">Shipping</span>
            <span>{totals.shippingFee === 0 ? 'Complimentary' : formatINR2(totals.shippingFee)}</span>
          </div>
          <div className="border-t border-[#E5E2DC] pt-1 flex justify-between text-[#555]">
            <span>Total Taxable Value</span>
            <span>{formatINR2(totals.totalTaxableValue)}</span>
          </div>
          {isIntra ? (
            <>
              <div className="flex justify-between text-[#555]">
                <span>CGST</span>
                <span>{formatINR2(totals.totalCgst)}</span>
              </div>
              <div className="flex justify-between text-[#555]">
                <span>SGST</span>
                <span>{formatINR2(totals.totalSgst)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between text-[#555]">
              <span>IGST</span>
              <span>{formatINR2(totals.totalIgst)}</span>
            </div>
          )}
          <div className="border-t-2 border-[#1A1A1A] pt-1.5 mt-1 flex justify-between text-[12px] font-bold text-[#1A1A1A]">
            <span>Grand Total</span>
            <span>{formatINR2(totals.grandTotal)}</span>
          </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex justify-between items-end border-t border-[#D4D0C8] pt-3 text-[10px]">
        <div className="text-[#555] space-y-0.5">
          <p className="font-medium text-[#1A1A1A]">Thank you for shopping with {seller.tradeName}!</p>
          <p>All product prices are inclusive of applicable GST.</p>
          <p>This is a computer-generated tax invoice.</p>
        </div>
        <div className="text-right">
          <p className="font-semibold text-[#1A1A1A]">For {seller.tradeName}</p>
          <div className="h-8" />
          <p className="border-t border-[#999] pt-1 text-[#555] px-2">Authorised Signatory</p>
        </div>
      </div>
    </div>
  );
}

export function InvoicePrintView({
  order,
  orders,
  sellerSettings,
  forceShow = false,
}: {
  order?: any;
  orders?: PrintableInvoiceOrder[];
  sellerSettings?: SellerGstSettings | RawSiteSettingsGst | null;
  forceShow?: boolean;
}) {
  const mounted = React.useSyncExternalStore(emptySubscribe, getSnapshot, getServerSnapshot);
  if (!mounted || typeof document === 'undefined') return null;

  const list: PrintableInvoiceOrder[] = orders
    ? orders
    : order
    ? [normalizeToPrintableOrder(order)]
    : [];

  const printable = list.filter((ord) => {
    if (!ord.id) return false;
    if (forceShow) return true;
    return !ord.status || CONFIRMED_STATUSES.has(ord.status.toLowerCase());
  });

  if (printable.length === 0) return null;

  const seller = resolveSellerGstSettings(sellerSettings);

  return createPortal(
    <>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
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
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            page-break-inside: auto;
          }
          tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          thead {
            display: table-header-group;
          }
        }
        .bl-print-portal {
          display: none;
        }
      `}</style>

      <div className="bl-print-portal">
        {printable.map((ord, idx) => (
          <TaxInvoiceSheet
            key={ord.id}
            order={ord}
            seller={seller}
            isLast={idx === printable.length - 1}
          />
        ))}
      </div>
    </>,
    document.body
  );
}

export function OrderFilter({ currentStatus, currentRange }: { currentStatus?: string; currentRange?: string }) {
  const router = useRouter();

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(window.location.search);
    if (e.target.value && e.target.value !== 'all') {
      params.set('status', e.target.value);
    } else {
      params.delete('status');
    }
    router.push(`?${params.toString()}`);
  };

  const handleRangeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(window.location.search);
    if (e.target.value && e.target.value !== 'all') {
      params.set('range', e.target.value);
    } else {
      params.delete('range');
    }
    router.push(`?${params.toString()}`);
  };

  return (
    <div className="flex gap-4 mb-6">
      <select value={currentStatus || 'all'} onChange={handleStatusChange} className="bg-white text-sm py-2.5 px-4 rounded-xl border border-[#EFECE6] text-[#1A1A1A] focus:outline-none focus:border-[#C9A94E] shadow-sm font-medium cursor-pointer">
        <option value="all">All Statuses</option>
        <option value="pending">Pending</option>
        <option value="confirmed">Confirmed</option>
        <option value="shipped">Shipped</option>
        <option value="delivered">Delivered</option>
        <option value="cancelled">Cancelled</option>
      </select>
      <select value={currentRange || 'all'} onChange={handleRangeChange} className="bg-white text-sm py-2.5 px-4 rounded-xl border border-[#EFECE6] text-[#1A1A1A] focus:outline-none focus:border-[#C9A94E] shadow-sm font-medium cursor-pointer">
        <option value="all">All Time</option>
        <option value="30">Last 30 Days</option>
        <option value="90">Last 90 Days</option>
        <option value="180">Last 180 Days</option>
      </select>
    </div>
  );
}

export function BuyItAgainButton({ item }: { item: any }) {
  const router = useRouter();

  const handleBuyItAgain = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    useCartStore.getState().setBuyNowItem({
      product: {
        id: item.products.id,
        name: item.products.name,
        price: item.unit_price,
        salePrice: item.unit_price,
        images: item.products.images || [],
        slug: item.products.id,
        category: 'reorder',
        categoryId: 'none',
        brand: 'none',
        brandId: 'none',
        skinType: 'all',
        shortDescription: '',
        description: '',
        stockQuantity: 10,
        rating: 5,
        reviewCount: 0,
        isFeatured: false,
        isActive: true,
      },
      quantity: 1,
    });
    router.push('/checkout');
  };

  return (
    <button onClick={handleBuyItAgain} className="text-xs font-semibold text-[#9A7B2F] border border-[#C9A94E] px-4 py-2 rounded-lg hover:bg-[#F9F7F3] transition-colors bg-white shadow-sm z-10 relative">
      Buy It Again
    </button>
  );
}

export function PrintInvoiceButton({ status }: { status?: string }) {
  const isConfirmed = !status || CONFIRMED_STATUSES.has(status.toLowerCase());
  if (!isConfirmed) return null;

  return (
    <button
      onClick={() => window.print()}
      className="flex items-center space-x-2 bg-[#9A7B2F] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#C9A94E] transition-colors shadow-sm"
    >
      <Printer size={16} />
      <span className="hidden sm:inline">Download Invoice</span>
    </button>
  );
}
