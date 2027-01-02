'use client';

import React, { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Truck,
  Package,
  Loader2,
  Printer,
  RefreshCw,
  Calendar,
  XCircle,
  ExternalLink,
  AlertCircle,
  MapPin,
  CheckCircle2,
  FileText,
  ClipboardList,
  Tag,
} from 'lucide-react';
import {
  assignAwbAction,
  cancelShipmentAction,
  createShipmentAction,
  generateInvoiceAction,
  generateLabelAction,
  generateManifestAction,
  getCourierRatesForOrderAction,
  getOrderShipmentAction,
  schedulePickupAction,
  updateSelfDeliveryAction,
} from '@/app/actions/shippingActions';
import type { CourierOption, ShipmentRecord } from '@/lib/shipping/types';
import type { OrderStatus } from '@/lib/orderStatus';
import {
  CollapsibleSection,
  ShipmentStatusBadge,
} from '@/components/admin/ui';
import AdminConfirmationModal from '@/app/admin/components/AdminConfirmationModal';

interface OrderShiprocketPanelProps {
  orderId: string;
  orderStatus: OrderStatus;
  deliveryPostcode?: string | null;
  orderAmount: number;
  selfFulfilPincodes?: string[];
  onPrintLocalInvoice?: () => Promise<void>;
  onPrintLocalLabel?: (riderNote: string) => void;
}

export function OrderShiprocketPanel({
  orderId,
  orderStatus,
  deliveryPostcode,
  orderAmount,
  selfFulfilPincodes = [],
  onPrintLocalInvoice,
  onPrintLocalLabel,
}: OrderShiprocketPanelProps) {
  const [shipment, setShipment] = useState<ShipmentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [overrideToShiprocket, setOverrideToShiprocket] = useState(false);
  const [selfNote, setSelfNote] = useState('');
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  // Editable parcel dimensions for Create Shipment
  const [weightKg, setWeightKg] = useState('0.5');
  const [lengthCm, setLengthCm] = useState('15');
  const [breadthCm, setBreadthCm] = useState('10');
  const [heightCm, setHeightCm] = useState('8');

  // Optional courier selection before assigning tracking number
  const [couriers, setCouriers] = useState<CourierOption[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<string>('');
  const [loadingRates, setLoadingRates] = useState(false);

  const refreshShipment = useCallback(async () => {
    setBusyAction('sync');
    setErrorMsg(null);
    try {
      const res = await getOrderShipmentAction(orderId, true);
      setShipment(res?.shipment ?? null);
      toast.success('Tracking updated.');
    } catch {
      setErrorMsg('Could not refresh tracking right now. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }, [orderId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setOverrideToShiprocket(false);
    setCouriers([]);
    setSelectedCourierId('');

    getOrderShipmentAction(orderId, false)
      .then((res) => {
        if (!cancelled) setShipment(res?.shipment ?? null);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Could not load shipping details right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const handleCreateShipment = async () => {
    setBusyAction('create');
    setErrorMsg(null);
    try {
      const res = await createShipmentAction(orderId, {
        weightKg: Number(weightKg) || 0.5,
        lengthCm: Number(lengthCm) || 15,
        breadthCm: Number(breadthCm) || 10,
        heightCm: Number(heightCm) || 8,
      });
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not create shipment. Please try again.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success(res.isDryRun ? 'Shipment created (test mode).' : 'Shipment created.');
    } catch {
      const msg = 'Could not create shipment. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadCouriers = async () => {
    const cleanPc = (deliveryPostcode || '').replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanPc)) {
      toast.error('This order does not have a valid 6-digit pincode.');
      return;
    }
    setLoadingRates(true);
    setErrorMsg(null);
    try {
      const res = await getCourierRatesForOrderAction({
        deliveryPostcode: cleanPc,
        cod: false,
        weightKg: Number(shipment?.weight_kg ?? weightKg) || 0.5,
        lengthCm: Number(shipment?.length_cm ?? lengthCm) || 15,
        breadthCm: Number(shipment?.breadth_cm ?? breadthCm) || 10,
        heightCm: Number(shipment?.height_cm ?? heightCm) || 8,
        declaredValue: orderAmount,
      });
      if (!res.success) {
        toast.error(res.error || 'Could not load courier options.');
        return;
      }
      setCouriers(res.couriers);
      if (res.couriers.length === 0) {
        toast.error(res.message || 'No couriers available for this pincode.');
      } else {
        toast.success(`Found ${res.couriers.length} courier option${res.couriers.length === 1 ? '' : 's'}.`);
      }
    } catch {
      toast.error('Could not load courier options right now.');
    } finally {
      setLoadingRates(false);
    }
  };

  const handleAssignAwb = async () => {
    if (!shipment) return;
    setBusyAction('awb');
    setErrorMsg(null);
    try {
      const courierId = selectedCourierId ? Number(selectedCourierId) : null;
      const res = await assignAwbAction(orderId, shipment.id, courierId);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not assign a courier. Please try again.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success(res.message || 'Courier assigned.');
    } catch {
      const msg = 'Could not assign a courier. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSchedulePickup = async () => {
    if (!shipment) return;
    setBusyAction('pickup');
    setErrorMsg(null);
    try {
      const res = await schedulePickupAction(orderId, shipment.id);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not schedule pickup. Please try again.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success(res.message || 'Pickup scheduled.');
    } catch {
      const msg = 'Could not schedule pickup. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const openDocument = (url: string | null | undefined, label: string) => {
    if (!url) return;
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (!opened) {
      toast.success(`Popup blocked — click "${label}" below to view the PDF.`);
    }
  };

  const handleGenerateLabel = async () => {
    if (!shipment) return;
    setBusyAction('label');
    setErrorMsg(null);
    try {
      const res = await generateLabelAction(shipment.id);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not create the shipping label.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success('Shipping label is ready.');
      openDocument(res.data.label_url, 'Open label');
    } catch {
      toast.error('Could not create the shipping label.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateInvoice = async () => {
    if (!shipment) return;
    setBusyAction('invoice');
    setErrorMsg(null);
    try {
      const res = await generateInvoiceAction(shipment.id);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not create the courier invoice.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success('Courier invoice is ready.');
      openDocument(res.data.invoice_url, 'Open invoice');
    } catch {
      toast.error('Could not create the courier invoice.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateManifest = async () => {
    if (!shipment) return;
    setBusyAction('manifest');
    setErrorMsg(null);
    try {
      const res = await generateManifestAction(shipment.id);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not create the pickup manifest.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success('Pickup manifest is ready.');
      openDocument(res.data.manifest_url, 'Open manifest');
    } catch {
      toast.error('Could not create the pickup manifest.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLocalInvoicePrint = async () => {
    if (!onPrintLocalInvoice) return;
    setBusyAction('local-invoice');
    try {
      await onPrintLocalInvoice();
    } finally {
      setBusyAction(null);
    }
  };

  const confirmCancelShipment = async () => {
    if (!shipment) return;
    setBusyAction('cancel');
    setErrorMsg(null);
    try {
      const res = await cancelShipmentAction(orderId, shipment.id);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not cancel this shipment.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      toast.success('Shipment cancelled.');
    } catch {
      toast.error('Could not cancel this shipment.');
    } finally {
      setBusyAction(null);
      setCancelConfirmOpen(false);
    }
  };

  const handleSelfDelivery = async (nextStatus: 'Out for Delivery' | 'Delivered' | 'Cancelled') => {
    setBusyAction(`self-${nextStatus}`);
    setErrorMsg(null);
    try {
      const res = await updateSelfDeliveryAction(orderId, nextStatus, selfNote);
      if (!res.success || !res.data) {
        const msg = res.error || 'Could not update delivery status.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setShipment(res.data);
      setSelfNote('');
      toast.success(res.message || `Marked as ${nextStatus.toLowerCase()}.`);
    } catch {
      toast.error('Could not update delivery status.');
    } finally {
      setBusyAction(null);
    }
  };

  const canCreate = ['confirmed', 'shipped'].includes(orderStatus);
  const isCancelled = shipment?.shipment_status === 'Cancelled';
  const isDelivered =
    shipment?.shipment_status === 'Delivered' || shipment?.shipment_status === 'RTO Delivered';
  const cleanPostcode = (deliveryPostcode || '').replace(/\D/g, '').slice(0, 6);
  const isAllowlistedMumbai = /^\d{6}$/.test(cleanPostcode) && selfFulfilPincodes.includes(cleanPostcode);
  const hasActiveSelfShipment = Boolean(shipment && shipment.provider === 'self' && !isCancelled);
  const hasActiveShiprocketShipment = Boolean(shipment && shipment.provider === 'shiprocket' && !isCancelled);
  const showSelfDelivery =
    hasActiveSelfShipment || (!hasActiveShiprocketShipment && isAllowlistedMumbai && !overrideToShiprocket);

  return (
    <div className="bg-white border border-[#E8E2DA] rounded-xl p-4 sm:p-5 space-y-4">
      <AdminConfirmationModal
        isOpen={cancelConfirmOpen}
        title="Cancel shipment?"
        message="This cancels the booked courier shipment for this order. You can create a new one afterward if needed."
        confirmText="Cancel shipment"
        isDanger
        isLoading={busyAction === 'cancel'}
        onConfirm={confirmCancelShipment}
        onClose={() => busyAction !== 'cancel' && setCancelConfirmOpen(false)}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {showSelfDelivery ? (
            <MapPin size={16} className="text-[#8F6E47] shrink-0" />
          ) : (
            <Truck size={16} className="text-[#8F6E47] shrink-0" />
          )}
          <h3 className="text-sm font-semibold text-[#1C1917] truncate">
            {showSelfDelivery ? 'Local delivery (Mumbai)' : 'Courier delivery'}
          </h3>
        </div>
        {shipment && (
          <ShipmentStatusBadge
            status={shipment.shipment_status}
            isDryRun={Boolean(shipment.is_dry_run)}
          />
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[#68625B] py-2">
          <Loader2 size={15} className="animate-spin text-[#8F6E47]" />
          <span>Loading delivery status…</span>
        </div>
      ) : showSelfDelivery ? (
        <div className="space-y-3">
          <p className="text-sm text-[#68625B]">
            Pincode <strong className="font-mono text-[#1C1917]">{cleanPostcode}</strong> is in your local Mumbai delivery area.
          </p>

          {!canCreate && !isDelivered ? (
            <p className="text-sm text-[#68625B] bg-[#FAF9F7] border border-[#E8E2DA] rounded-lg px-3 py-2.5">
              Confirm payment before updating delivery status.
            </p>
          ) : isDelivered ? (
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5">
              <CheckCircle2 size={16} />
              Delivered by your team
            </div>
          ) : (
            <div className="space-y-3">
              {/* Single clear next step */}
              {shipment?.shipment_status !== 'Out for Delivery' ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleSelfDelivery('Out for Delivery')}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {busyAction === 'self-Out for Delivery' ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Truck size={15} />
                  )}
                  Mark out for delivery
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleSelfDelivery('Delivered')}
                  className="w-full px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {busyAction === 'self-Delivered' ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={15} />
                  )}
                  Mark delivered
                </button>
              )}

              <input
                type="text"
                value={selfNote}
                onChange={(e) => setSelfNote(e.target.value)}
                placeholder="Optional note (e.g., rider name or delivery time)"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
              />

              <CollapsibleSection title="More delivery options">
                <div className="flex flex-wrap gap-2">
                  {shipment?.shipment_status !== 'Out for Delivery' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleSelfDelivery('Delivered')}
                      className="px-3 py-2 rounded-lg bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 size={14} className="text-emerald-700" />
                      Mark delivered directly
                    </button>
                  )}
                  {!hasActiveSelfShipment && (
                    <button
                      type="button"
                      onClick={() => setOverrideToShiprocket(true)}
                      className="px-3 py-2 rounded-lg bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] cursor-pointer"
                    >
                      Use courier instead
                    </button>
                  )}
                  {hasActiveSelfShipment && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleSelfDelivery('Cancelled')}
                      className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-sm font-medium text-rose-700 cursor-pointer"
                    >
                      Cancel local delivery & switch to courier
                    </button>
                  )}
                </div>
              </CollapsibleSection>
            </div>
          )}

          {(canCreate || isDelivered) && (onPrintLocalInvoice || onPrintLocalLabel) && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E2DA]">
              {onPrintLocalInvoice && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLocalInvoicePrint}
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-[#1C1917] text-sm font-medium disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busyAction === 'local-invoice' ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <FileText size={14} />
                  )}
                  Print invoice
                </button>
              )}
              {onPrintLocalLabel && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => onPrintLocalLabel(selfNote)}
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-[#1C1917] text-sm font-medium disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Tag size={14} />
                  Print delivery slip
                </button>
              )}
            </div>
          )}
        </div>
      ) : !shipment || isCancelled ? (
        <div className="space-y-3">
          {isAllowlistedMumbai && overrideToShiprocket && (
            <div className="flex items-center justify-between gap-2 text-xs text-[#785B38] bg-[#F5EFE6] border border-[#DFD2C0] rounded-lg px-3 py-2">
              <span>Sending this Mumbai order by courier instead.</span>
              <button
                type="button"
                onClick={() => setOverrideToShiprocket(false)}
                className="underline font-medium shrink-0 cursor-pointer"
              >
                Use local delivery
              </button>
            </div>
          )}
          {isCancelled && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              The previous shipment was cancelled. You can create a new one below.
            </p>
          )}
          {!canCreate ? (
            <p className="text-sm text-[#68625B] bg-[#FAF9F7] border border-[#E8E2DA] rounded-lg px-3 py-2.5">
              Confirm payment before booking a courier shipment.
            </p>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCreateShipment}
                className="w-full px-4 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {busyAction === 'create' ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Package size={15} />
                )}
                Create shipment
              </button>

              <CollapsibleSection
                title="Parcel size & weight"
                badge={`${weightKg} kg · ${lengthCm}×${breadthCm}×${heightCm} cm`}
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <label className="text-xs font-medium text-[#68625B]">
                    Weight (kg)
                    <input
                      type="number"
                      step="0.1"
                      min="0.05"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 text-sm text-[#1C1917] bg-white border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#68625B]">
                    Length (cm)
                    <input
                      type="number"
                      min="1"
                      value={lengthCm}
                      onChange={(e) => setLengthCm(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 text-sm text-[#1C1917] bg-white border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#68625B]">
                    Width (cm)
                    <input
                      type="number"
                      min="1"
                      value={breadthCm}
                      onChange={(e) => setBreadthCm(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 text-sm text-[#1C1917] bg-white border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#68625B]">
                    Height (cm)
                    <input
                      type="number"
                      min="1"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 text-sm text-[#1C1917] bg-white border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47]"
                    />
                  </label>
                </div>
              </CollapsibleSection>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Clean readable summary */}
          <div className="grid grid-cols-2 gap-3 text-sm bg-[#FAF9F7] border border-[#E8E2DA] rounded-lg p-3">
            <div>
              <span className="block text-xs text-[#68625B]">Courier</span>
              <span className="font-medium text-[#1C1917]">{shipment.courier_name || 'Not chosen yet'}</span>
            </div>
            <div>
              <span className="block text-xs text-[#68625B]">Tracking number (AWB)</span>
              <span className="font-mono text-xs font-medium text-[#1C1917]">
                {shipment.awb_code || 'Pending'}
              </span>
            </div>
            {shipment.pickup_scheduled_date && (
              <div className="col-span-2">
                <span className="block text-xs text-[#68625B]">Pickup scheduled</span>
                <span className="font-medium text-[#1C1917]">{shipment.pickup_scheduled_date}</span>
              </div>
            )}
          </div>

          {/* Primary next-step action based on current stage */}
          {!shipment.awb_code ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleAssignAwb}
              className="w-full px-4 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {busyAction === 'awb' ? <Loader2 size={15} className="animate-spin" /> : <Truck size={15} />}
              Assign courier
            </button>
          ) : shipment.pickup_status !== 'scheduled' && !isDelivered ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSchedulePickup}
              className="w-full px-4 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {busyAction === 'pickup' ? <Loader2 size={15} className="animate-spin" /> : <Calendar size={15} />}
              Schedule pickup
            </button>
          ) : shipment.label_url ? (
            <a
              href={shipment.label_url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full px-4 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Printer size={15} />
              Open shipping label
            </a>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleGenerateLabel}
              className="w-full px-4 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {busyAction === 'label' ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
              Download shipping label
            </button>
          )}

          {/* Optional courier comparison before assigning */}
          {!shipment.awb_code && (
            <CollapsibleSection title="Choose a specific courier (optional)">
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleLoadCouriers}
                  disabled={loadingRates}
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loadingRates && <Loader2 size={14} className="animate-spin" />}
                  Compare courier rates
                </button>
                {couriers.length > 0 && (
                  <select
                    value={selectedCourierId}
                    onChange={(e) => setSelectedCourierId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E8E2DA] rounded-lg bg-white text-[#1C1917] focus:outline-none focus:border-[#8F6E47]"
                  >
                    <option value="">Pick the recommended courier automatically</option>
                    {couriers.map((c) => (
                      <option key={c.courierCompanyId} value={c.courierCompanyId}>
                        {c.courierName} · ₹{c.rate}
                        {c.estimatedDeliveryDays ? ` (${c.estimatedDeliveryDays} days)` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </CollapsibleSection>
          )}

          {/* Documents & More shipping options */}
          <CollapsibleSection title="Documents & more options">
            <div className="flex flex-wrap gap-2">
              {shipment.label_url ? (
                <a
                  href={shipment.label_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  Open label
                </a>
              ) : (
                shipment.awb_code && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleGenerateLabel}
                    className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'label' ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                    Create label
                  </button>
                )
              )}

              {shipment.invoice_url ? (
                <a
                  href={shipment.invoice_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5"
                >
                  <FileText size={14} />
                  Open invoice
                </a>
              ) : (
                shipment.shiprocket_order_id && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleGenerateInvoice}
                    className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'invoice' ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                    Create invoice
                  </button>
                )
              )}

              {shipment.manifest_url ? (
                <a
                  href={shipment.manifest_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5"
                >
                  <ClipboardList size={14} />
                  Open manifest
                </a>
              ) : (
                shipment.awb_code &&
                shipment.pickup_status === 'scheduled' && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleGenerateManifest}
                    className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'manifest' ? <Loader2 size={14} className="animate-spin" /> : <ClipboardList size={14} />}
                    Create manifest
                  </button>
                )
              )}

              {shipment.awb_code && !shipment.is_dry_run && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={refreshShipment}
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw size={14} className={busyAction === 'sync' ? 'animate-spin' : ''} />
                  Refresh tracking
                </button>
              )}

              {shipment.tracking_url && (
                <a
                  href={shipment.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-sm font-medium text-[#785B38] inline-flex items-center gap-1.5"
                >
                  Track package
                  <ExternalLink size={14} />
                </a>
              )}
            </div>

            <div className="pt-3 border-t border-[#E8E2DA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#68625B]">
              <span>
                Courier ref: <span className="font-mono">{shipment.shiprocket_shipment_id || '—'}</span>
              </span>
              {!isDelivered && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setCancelConfirmOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <XCircle size={13} />
                  Cancel shipment
                </button>
              )}
            </div>
          </CollapsibleSection>
        </div>
      )}

      {(errorMsg || shipment?.last_error) && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-start gap-2">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>{errorMsg || shipment?.last_error}</span>
        </div>
      )}
    </div>
  );
}
