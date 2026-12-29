'use client';

import React, { useState } from 'react';
import { Truck, RefreshCw, MapPin, ExternalLink, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { ShipmentEventRecord, ShipmentRecord } from '@/lib/shipping/types';

interface OrderTrackingTimelineProps {
  orderId: string;
  initialShipment: ShipmentRecord | null;
  initialEvents: ShipmentEventRecord[];
  fallbackCourierName?: string | null;
  fallbackTrackingNumber?: string | null;
  fallbackTrackingUrl?: string | null;
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'In Transit':
    case 'Out for Delivery':
    case 'Picked Up':
      return 'bg-amber-50 text-[#9A7B2F] border-[#C9A94E]/40';
    case 'Cancelled':
    case 'Exception':
    case 'RTO Initiated':
    case 'RTO Delivered':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-[#F9F7F3] text-[#4E463F] border-[#EFECE6]';
  }
}

function formatEventTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrderTrackingTimeline({
  orderId,
  initialShipment,
  initialEvents,
  fallbackCourierName,
  fallbackTrackingNumber,
  fallbackTrackingUrl,
}: OrderTrackingTimelineProps) {
  const [shipment, setShipment] = useState<ShipmentRecord | null>(initialShipment);
  const [events, setEvents] = useState<ShipmentEventRecord[]>(initialEvents);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const courierName = shipment?.courier_name || fallbackCourierName;
  const awbCode = shipment?.awb_code || fallbackTrackingNumber;
  const trackingUrl = shipment?.tracking_url || fallbackTrackingUrl;

  if (!shipment && !courierName && !awbCode && !trackingUrl) {
    return null;
  }

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/shipping/track/${encodeURIComponent(orderId)}?sync=1`, {
        method: 'GET',
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json?.error || 'Could not refresh tracking right now.');
        return;
      }
      if (json.shipment) setShipment(json.shipment);
      if (Array.isArray(json.events)) setEvents(json.events);
    } catch {
      setErrorMsg('Network error while refreshing tracking.');
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-[#EFECE6] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Truck size={16} className="text-[#9A7B2F]" />
            <span className="text-sm font-semibold text-[#1A1A1A]">
              {shipment?.provider === 'self' ? 'Direct Local Delivery' : 'Shipment Tracking'}
            </span>
            {shipment && (
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(
                  shipment.shipment_status
                )}`}
              >
                {shipment.shipment_status}
                {shipment.is_dry_run ? ' (Preview)' : ''}
              </span>
            )}
          </div>
          <div className="text-xs text-[#5C554D] flex flex-wrap gap-x-4 gap-y-1">
            {courierName && (
              <span>
                <strong className="text-[#1A1A1A]">Courier:</strong> {courierName}
              </span>
            )}
            {awbCode && (
              <span className="font-mono">
                <strong className="font-sans text-[#1A1A1A]">AWB:</strong> {awbCode}
              </span>
            )}
            {shipment?.pickup_scheduled_date && (
              <span>
                <strong className="text-[#1A1A1A]">Pickup:</strong> {shipment.pickup_scheduled_date}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {shipment?.provider === 'shiprocket' && shipment?.awb_code && !shipment.is_dry_run && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EFECE6] bg-white text-xs font-semibold text-[#4E463F] hover:border-[#C9A94E] hover:text-[#9A7B2F] transition-colors disabled:opacity-50"
            >
              <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
              {isRefreshing ? 'Syncing...' : 'Refresh'}
            </button>
          )}
          {trackingUrl && (
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C9A94E] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#b0923e] transition-colors"
            >
              Track Shipment
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {events.length > 0 && (
        <div className="bg-[#FCFBF9] border border-[#EFECE6] rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7B2F] mb-3">
            Tracking Updates
          </p>
          <ol className="relative border-l border-[#E6DFD3] ml-2 space-y-3">
            {events.map((ev, idx) => (
              <li key={ev.id} className="ml-4">
                <span
                  className={`absolute -left-1.5 mt-1 w-3 h-3 rounded-full border-2 border-white ${
                    idx === 0 ? 'bg-[#C9A94E]' : 'bg-[#D6CFC2]'
                  }`}
                />
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <p className="text-xs font-semibold text-[#1A1A1A] flex items-center gap-1.5">
                    {idx === 0 && ev.status === 'Delivered' && (
                      <CheckCircle2 size={13} className="text-emerald-600" />
                    )}
                    {ev.status_description || ev.status}
                  </p>
                  {ev.event_timestamp && (
                    <span className="text-[11px] text-[#706A60] flex items-center gap-1">
                      <Clock size={11} />
                      {formatEventTime(ev.event_timestamp)}
                    </span>
                  )}
                </div>
                {ev.location && (
                  <p className="text-[11px] text-[#706A60] flex items-center gap-1 mt-0.5">
                    <MapPin size={11} />
                    {ev.location}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
