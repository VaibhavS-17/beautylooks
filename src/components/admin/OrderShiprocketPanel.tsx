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

  // Editable parcel dimensions for Create Shipment
  const [weightKg, setWeightKg] = useState('0.5');
  const [lengthCm, setLengthCm] = useState('15');
  const [breadthCm, setBreadthCm] = useState('10');
  const [heightCm, setHeightCm] = useState('8');

  // Optional courier selection before AWB assignment
  const [couriers, setCouriers] = useState<CourierOption[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<string>('');
  const [loadingRates, setLoadingRates] = useState(false);

  const refreshShipment = useCallback(async () => {
    setBusyAction('sync');
    setErrorMsg(null);
    try {
      const res = await getOrderShipmentAction(orderId, true);
      setShipment(res?.shipment ?? null);
      toast.success('Tracking synced');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync shipment details.');
    } finally {
      setBusyAction(null);
    }
  }, [orderId]);

  useEffect(() => {
    let cancelled = false;
    getOrderShipmentAction(orderId, false)
      .then((res) => {
        if (!cancelled) setShipment(res?.shipment ?? null);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load shipment details.');
        }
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
        setErrorMsg(res.error || 'Failed to create shipment.');
        toast.error(res.error || 'Failed to create shipment.');
        return;
      }
      setShipment(res.data);
      toast.success(res.isDryRun ? 'Shipment created (Dry-Run)' : 'Shiprocket shipment created!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create shipment.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadCouriers = async () => {
    const cleanPc = (deliveryPostcode || '').replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanPc)) {
      toast.error('Order has no valid 6-digit delivery pincode.');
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
        toast.error(res.error || 'Could not load courier rates.');
        return;
      }
      setCouriers(res.couriers);
      if (res.couriers.length === 0) {
        toast.error(res.message || 'No couriers available for this pincode.');
      } else {
        toast.success(`Loaded ${res.couriers.length} courier option(s).`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to fetch courier rates.');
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
        setErrorMsg(res.error || 'Failed to assign AWB.');
        toast.error(res.error || 'Failed to assign AWB.');
        return;
      }
      setShipment(res.data);
      toast.success(res.message || 'AWB assigned!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to assign AWB.';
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
        setErrorMsg(res.error || 'Failed to schedule pickup.');
        toast.error(res.error || 'Failed to schedule pickup.');
        return;
      }
      setShipment(res.data);
      toast.success(res.message || 'Pickup scheduled!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to schedule pickup.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateLabel = async () => {
    if (!shipment) return;
    setBusyAction('label');
    setErrorMsg(null);
    try {
      const res = await generateLabelAction(shipment.id);
      if (!res.success || !res.data) {
        setErrorMsg(res.error || 'Failed to generate label.');
        toast.error(res.error || 'Failed to generate label.');
        return;
      }
      setShipment(res.data);
      toast.success('Label generated!');
      if (res.data.label_url) {
        const opened = window.open(res.data.label_url, '_blank', 'noopener,noreferrer');
        if (!opened) toast.success('Popup blocked — click "Open Label" to view PDF.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate label.';
      setErrorMsg(msg);
      toast.error(msg);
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
        setErrorMsg(res.error || 'Failed to generate Shiprocket invoice.');
        toast.error(res.error || 'Failed to generate Shiprocket invoice.');
        return;
      }
      setShipment(res.data);
      toast.success('Shiprocket invoice ready!');
      if (res.data.invoice_url) {
        const opened = window.open(res.data.invoice_url, '_blank', 'noopener,noreferrer');
        if (!opened) toast.success('Popup blocked — click "Open Invoice" to view PDF.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate Shiprocket invoice.';
      setErrorMsg(msg);
      toast.error(msg);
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
        setErrorMsg(res.error || 'Failed to generate manifest.');
        toast.error(res.error || 'Failed to generate manifest.');
        return;
      }
      setShipment(res.data);
      toast.success('Manifest ready!');
      if (res.data.manifest_url) {
        const opened = window.open(res.data.manifest_url, '_blank', 'noopener,noreferrer');
        if (!opened) toast.success('Popup blocked — click "Open Manifest" to view PDF.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate manifest.';
      setErrorMsg(msg);
      toast.error(msg);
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

  const handleCancelShipment = async () => {
    if (!shipment) return;
    if (!window.confirm('Cancel this Shiprocket shipment?')) return;
    setBusyAction('cancel');
    setErrorMsg(null);
    try {
      const res = await cancelShipmentAction(orderId, shipment.id);
      if (!res.success || !res.data) {
        setErrorMsg(res.error || 'Failed to cancel shipment.');
        toast.error(res.error || 'Failed to cancel shipment.');
        return;
      }
      setShipment(res.data);
      toast.success('Shipment cancelled.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel shipment.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelfDelivery = async (nextStatus: 'Out for Delivery' | 'Delivered' | 'Cancelled') => {
    setBusyAction(`self-${nextStatus}`);
    setErrorMsg(null);
    try {
      const res = await updateSelfDeliveryAction(orderId, nextStatus, selfNote);
      if (!res.success || !res.data) {
        setErrorMsg(res.error || 'Failed to update local delivery status.');
        toast.error(res.error || 'Failed to update local delivery status.');
        return;
      }
      setShipment(res.data);
      setSelfNote('');
      toast.success(res.message || `Marked ${nextStatus}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update local delivery status.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const canCreate = ['confirmed', 'shipped'].includes(orderStatus);
  const isCancelled = shipment?.shipment_status === 'Cancelled';
  const isDelivered = shipment?.shipment_status === 'Delivered' || shipment?.shipment_status === 'RTO Delivered';
  const cleanPostcode = (deliveryPostcode || '').replace(/\D/g, '').slice(0, 6);
  const isAllowlistedMumbai = /^\d{6}$/.test(cleanPostcode) && selfFulfilPincodes.includes(cleanPostcode);
  const hasActiveSelfShipment = Boolean(shipment && shipment.provider === 'self' && !isCancelled);
  const hasActiveShiprocketShipment = Boolean(shipment && shipment.provider === 'shiprocket' && !isCancelled);
  const showSelfDelivery =
    hasActiveSelfShipment || (!hasActiveShiprocketShipment && isAllowlistedMumbai && !overrideToShiprocket);

  return (
    <div className="border-t border-[#EFECE6] pt-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[#8C8885] font-semibold uppercase tracking-wider flex items-center gap-1">
          {showSelfDelivery ? (
            <MapPin size={11} className="text-[#CA8A04]" />
          ) : (
            <Truck size={11} className="text-[#CA8A04]" />
          )}
          {showSelfDelivery ? 'Local Self-Delivery (Mumbai)' : 'Shiprocket Fulfilment'}
        </span>
        {shipment && (
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase border ${
              shipment.shipment_status === 'Delivered'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : isCancelled || shipment.shipment_status === 'Exception'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-amber-50 text-[#9A7B2F] border-[#CA8A04]/30'
            }`}
          >
            {shipment.shipment_status}
            {shipment.is_dry_run ? ' · Dry Run' : ''}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-1.5 text-stone-500 py-1">
          <Loader2 size={12} className="animate-spin text-[#CA8A04]" />
          <span>Loading shipment status...</span>
        </div>
      ) : showSelfDelivery ? (
        <div className="space-y-2 bg-[#FAF9F6] border border-[#EFECE6] rounded-lg p-2.5">
          <p className="text-[11px] text-[#57534E]">
            Pincode <strong className="font-mono">{cleanPostcode}</strong> is in your local Mumbai allowlist — fulfilled directly by Beauty Looks.
          </p>
          {!canCreate && !isDelivered ? (
            <p className="text-[11px] text-stone-500">
              Confirm order payment before updating local delivery status.
            </p>
          ) : isDelivered ? (
            <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
              <CheckCircle2 size={13} />
              Delivered directly by Beauty Looks.
            </p>
          ) : (
            <>
              <input
                type="text"
                value={selfNote}
                onChange={(e) => setSelfNote(e.target.value)}
                placeholder="Optional rider name / delivery note"
                className="w-full px-2 py-1.5 text-[11px] bg-white border border-[#EFECE6] rounded focus:outline-none focus:border-[#CA8A04]"
              />
              <div className="flex flex-wrap gap-1.5">
                {shipment?.shipment_status !== 'Out for Delivery' && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleSelfDelivery('Out for Delivery')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1C1917] text-white text-[10px] font-semibold hover:bg-[#332E2A] disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    {busyAction === 'self-Out for Delivery' ? (
                      <Loader2 size={10} className="animate-spin" />
                    ) : (
                      <Truck size={10} />
                    )}
                    Mark Out for Delivery
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleSelfDelivery('Delivered')}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {busyAction === 'self-Delivered' ? (
                    <Loader2 size={10} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={10} />
                  )}
                  Mark Delivered
                </button>
                {!hasActiveSelfShipment && (
                  <button
                    type="button"
                    onClick={() => setOverrideToShiprocket(true)}
                    className="px-2 py-1.5 rounded-lg border border-[#EFECE6] bg-white text-[10px] font-semibold text-[#57534E] hover:border-[#CA8A04] hover:text-[#9A7B2F] ml-auto"
                  >
                    Ship via Shiprocket instead
                  </button>
                )}
              </div>
              {hasActiveSelfShipment && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleSelfDelivery('Cancelled')}
                  className="text-[10px] text-red-600 hover:underline"
                >
                  Cancel local delivery record (to switch to Shiprocket)
                </button>
              )}
            </>
          )}
          {(canCreate || isDelivered) && (onPrintLocalInvoice || onPrintLocalLabel) && (
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#EFECE6]">
              {onPrintLocalInvoice && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLocalInvoicePrint}
                  className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {busyAction === 'local-invoice' ? (
                    <Loader2 size={10} className="animate-spin" />
                  ) : (
                    <FileText size={10} />
                  )}
                  Print Invoice (A4)
                </button>
              )}
              {onPrintLocalLabel && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => onPrintLocalLabel(selfNote)}
                  className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] disabled:opacity-50 inline-flex items-center gap-1"
                >
                  <Tag size={10} />
                  Print Label / Slip
                </button>
              )}
            </div>
          )}
        </div>
      ) : !shipment || isCancelled ? (
        <div className="space-y-2 bg-[#FAF9F6] border border-[#EFECE6] rounded-lg p-2.5">
          {isAllowlistedMumbai && overrideToShiprocket && (
            <div className="flex items-center justify-between text-[11px] text-[#9A7B2F] bg-amber-50 border border-[#CA8A04]/25 rounded px-2 py-1">
              <span>Override: shipping Mumbai order via Shiprocket</span>
              <button
                type="button"
                onClick={() => setOverrideToShiprocket(false)}
                className="underline font-semibold ml-2"
              >
                Use Self-Delivery
              </button>
            </div>
          )}
          {isCancelled && (
            <p className="text-[11px] text-red-600">
              Previous shipment ({shipment?.channel_order_id}) was cancelled.
            </p>
          )}
          {!canCreate ? (
            <p className="text-[11px] text-stone-500">
              Confirm order payment before creating a Shiprocket shipment.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-1.5">
                <label className="text-[10px] text-stone-500">
                  Weight (kg)
                  <input
                    type="number"
                    step="0.1"
                    min="0.05"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="mt-0.5 w-full px-1.5 py-1 text-[11px] bg-white border border-[#EFECE6] rounded"
                  />
                </label>
                <label className="text-[10px] text-stone-500">
                  L (cm)
                  <input
                    type="number"
                    min="1"
                    value={lengthCm}
                    onChange={(e) => setLengthCm(e.target.value)}
                    className="mt-0.5 w-full px-1.5 py-1 text-[11px] bg-white border border-[#EFECE6] rounded"
                  />
                </label>
                <label className="text-[10px] text-stone-500">
                  B (cm)
                  <input
                    type="number"
                    min="1"
                    value={breadthCm}
                    onChange={(e) => setBreadthCm(e.target.value)}
                    className="mt-0.5 w-full px-1.5 py-1 text-[11px] bg-white border border-[#EFECE6] rounded"
                  />
                </label>
                <label className="text-[10px] text-stone-500">
                  H (cm)
                  <input
                    type="number"
                    min="1"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="mt-0.5 w-full px-1.5 py-1 text-[11px] bg-white border border-[#EFECE6] rounded"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCreateShipment}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#1C1917] text-white text-[11px] font-semibold hover:bg-[#332E2A] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {busyAction === 'create' ? <Loader2 size={12} className="animate-spin" /> : <Package size={12} />}
                <span>Create Shiprocket Shipment</span>
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2 bg-[#FAF9F6] border border-[#EFECE6] rounded-lg p-2.5">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
            <p>
              <span className="text-stone-500">SR Order:</span>{' '}
              <span className="font-mono">{shipment.shiprocket_order_id || '—'}</span>
            </p>
            <p>
              <span className="text-stone-500">SR Ship:</span>{' '}
              <span className="font-mono">{shipment.shiprocket_shipment_id || '—'}</span>
            </p>
            <p>
              <span className="text-stone-500">AWB:</span>{' '}
              <span className="font-mono">{shipment.awb_code || 'Not assigned'}</span>
            </p>
            <p className="truncate">
              <span className="text-stone-500">Courier:</span> {shipment.courier_name || '—'}
            </p>
            {shipment.pickup_scheduled_date && (
              <p className="col-span-2">
                <span className="text-stone-500">Pickup Date:</span> {shipment.pickup_scheduled_date}
              </p>
            )}
          </div>

          {/* Step 2: Assign Courier / AWB */}
          {!shipment.awb_code && (
            <div className="space-y-1.5 pt-1 border-t border-[#EFECE6]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLoadCouriers}
                  disabled={loadingRates}
                  className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[10px] font-semibold text-[#4E463F] hover:border-[#CA8A04] inline-flex items-center gap-1"
                >
                  {loadingRates && <Loader2 size={10} className="animate-spin" />}
                  Compare Couriers
                </button>
                {couriers.length > 0 && (
                  <select
                    value={selectedCourierId}
                    onChange={(e) => setSelectedCourierId(e.target.value)}
                    className="flex-1 min-w-0 px-1.5 py-1 text-[10px] border border-[#EFECE6] rounded bg-white"
                  >
                    <option value="">Auto-assign recommended</option>
                    {couriers.map((c) => (
                      <option key={c.courierCompanyId} value={c.courierCompanyId}>
                        {c.courierName} · ₹{c.rate}
                        {c.estimatedDeliveryDays ? ` (${c.estimatedDeliveryDays}d)` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleAssignAwb}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#CA8A04] text-white text-[11px] font-semibold hover:bg-[#b07803] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {busyAction === 'awb' ? <Loader2 size={12} className="animate-spin" /> : <Truck size={12} />}
                <span>Assign Courier & Generate AWB</span>
              </button>
            </div>
          )}

          {/* Step 3+: Pickup, Label, Sync, Cancel */}
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#EFECE6]">
            {shipment.awb_code && shipment.pickup_status !== 'scheduled' && !isDelivered && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleSchedulePickup}
                className="px-2 py-1 rounded bg-[#1C1917] text-white text-[10px] font-semibold hover:bg-[#332E2A] disabled:opacity-50 inline-flex items-center gap-1"
              >
                {busyAction === 'pickup' ? <Loader2 size={10} className="animate-spin" /> : <Calendar size={10} />}
                Schedule Pickup
              </button>
            )}

            {shipment.label_url ? (
              <a
                href={shipment.label_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] inline-flex items-center gap-1"
              >
                <Printer size={10} />
                Open Label
              </a>
            ) : (
              shipment.awb_code && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleGenerateLabel}
                  className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {busyAction === 'label' ? <Loader2 size={10} className="animate-spin" /> : <Printer size={10} />}
                  Generate Label
                </button>
              )
            )}

            {shipment.invoice_url ? (
              <a
                href={shipment.invoice_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] inline-flex items-center gap-1"
              >
                <FileText size={10} />
                Open Invoice
              </a>
            ) : (
              shipment.shiprocket_order_id && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleGenerateInvoice}
                  className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {busyAction === 'invoice' ? <Loader2 size={10} className="animate-spin" /> : <FileText size={10} />}
                  Generate Invoice
                </button>
              )
            )}

            {shipment.manifest_url ? (
              <a
                href={shipment.manifest_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] inline-flex items-center gap-1"
              >
                <ClipboardList size={10} />
                Open Manifest
              </a>
            ) : (
              shipment.awb_code &&
              shipment.pickup_status === 'scheduled' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleGenerateManifest}
                  className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {busyAction === 'manifest' ? <Loader2 size={10} className="animate-spin" /> : <ClipboardList size={10} />}
                  Generate Manifest
                </button>
              )
            )}

            {shipment.awb_code && !shipment.is_dry_run && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={refreshShipment}
                className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#1C1917] text-[10px] font-semibold hover:border-[#CA8A04] disabled:opacity-50 inline-flex items-center gap-1"
              >
                <RefreshCw size={10} className={busyAction === 'sync' ? 'animate-spin' : ''} />
                Sync
              </button>
            )}

            {shipment.tracking_url && (
              <a
                href={shipment.tracking_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded border border-[#EFECE6] bg-white text-[#CA8A04] text-[10px] font-semibold hover:underline inline-flex items-center gap-1"
              >
                Track
                <ExternalLink size={10} />
              </a>
            )}

            {!isDelivered && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCancelShipment}
                className="px-2 py-1 rounded border border-red-200 bg-red-50 text-red-700 text-[10px] font-semibold hover:bg-red-100 disabled:opacity-50 inline-flex items-center gap-1 ml-auto"
              >
                {busyAction === 'cancel' ? <Loader2 size={10} className="animate-spin" /> : <XCircle size={10} />}
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {(errorMsg || shipment?.last_error) && (
        <p className="text-[11px] text-red-600 flex items-start gap-1">
          <AlertCircle size={12} className="shrink-0 mt-0.5" />
          <span>{errorMsg || shipment?.last_error}</span>
        </p>
      )}
    </div>
  );
}
