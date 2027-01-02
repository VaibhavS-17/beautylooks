'use client';

import React, { useState } from 'react';
import { Bell, Mail, Loader2, Check, BellOff } from 'lucide-react';
import { updateMyEmailPreferences } from '@/app/actions/emailPreferenceActions';

interface EmailPreferencesManagerProps {
  initialPromotionalOptIn: boolean;
  initialRestockOptIn: boolean;
}

export default function EmailPreferencesManager({
  initialPromotionalOptIn,
  initialRestockOptIn,
}: EmailPreferencesManagerProps) {
  const [promotionalOptIn, setPromotionalOptIn] = useState(initialPromotionalOptIn);
  const [restockOptIn, setRestockOptIn] = useState(initialRestockOptIn);
  const [loading, setLoading] = useState<'save' | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleUpdate = async (nextPromo: boolean, nextRestock: boolean, mode: 'save' | 'all') => {
    setLoading(mode);
    setError(null);
    setSuccessMsg(null);

    const res = await updateMyEmailPreferences({
      promotionalOptIn: nextPromo,
      restockOptIn: nextRestock,
    });

    if (!res.success) {
      setError(res.error || 'Failed to save email preferences.');
    } else {
      setPromotionalOptIn(nextPromo);
      setRestockOptIn(nextRestock);
      setSuccessMsg(
        !nextPromo && !nextRestock
          ? 'Unsubscribed from all notifications and promotional emails.'
          : 'Email preferences updated.'
      );
      setTimeout(() => setSuccessMsg(null), 4000);
    }

    setLoading(null);
  };

  const allUnsubscribed = !promotionalOptIn && !restockOptIn;

  return (
    <div className="space-y-6 mt-12 animate-in slide-in-from-bottom-3 duration-500 delay-100 fill-mode-both">
      <div className="flex items-center justify-between border-b border-[#EFECE6] pb-4">
        <h3 className="font-display text-xl font-semibold tracking-wide text-[#1A1A1A] flex items-center space-x-2">
          <Bell size={20} className="text-[#9A7B2F]" />
          <span>Notifications &amp; Email Preferences</span>
          {successMsg && (
            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full flex items-center">
              <Check size={12} className="mr-1" /> Saved
            </span>
          )}
        </h3>
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm border border-red-200">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="bg-green-50 text-green-700 p-3 rounded-lg text-sm border border-green-200 flex items-center space-x-2">
          <Check size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="bg-[#FCFBF9] border border-[#EFECE6] rounded-2xl p-6 shadow-sm space-y-5">
        <div className="space-y-3">
          <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-[#EFECE6] bg-white cursor-pointer hover:border-[#C9A94E60] transition-colors">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[#F9F7F3] flex items-center justify-center text-[#9A7B2F] shrink-0 mt-0.5">
                <Bell size={16} />
              </div>
              <div>
                <span className="block text-sm font-semibold text-[#1A1A1A]">
                  Back-in-Stock Alerts
                </span>
                <span className="block text-xs text-[#706A60] mt-0.5">
                  Receive email notifications when products you requested are restocked.
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={restockOptIn}
              onChange={(e) => setRestockOptIn(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#9A7B2F] rounded cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-[#EFECE6] bg-white cursor-pointer hover:border-[#C9A94E60] transition-colors">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[#F9F7F3] flex items-center justify-center text-[#9A7B2F] shrink-0 mt-0.5">
                <Mail size={16} />
              </div>
              <div>
                <span className="block text-sm font-semibold text-[#1A1A1A]">
                  Promotional &amp; Newsletter Emails
                </span>
                <span className="block text-xs text-[#706A60] mt-0.5">
                  Receive exclusive offers, seasonal discounts, and new launch updates.
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={promotionalOptIn}
              onChange={(e) => setPromotionalOptIn(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#9A7B2F] rounded cursor-pointer shrink-0"
            />
          </label>
        </div>

        <p className="text-[11px] text-[#706A60]">
          Order confirmations, shipping updates, and payment receipts are transactional and will always be sent.
        </p>

        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-4 border-t border-[#EFECE6]">
          <button
            type="button"
            onClick={() => handleUpdate(false, false, 'all')}
            disabled={loading !== null || allUnsubscribed}
            className="border border-red-200 bg-red-50 text-red-700 px-5 py-2.5 rounded-full text-sm font-medium hover:bg-red-100 transition-colors flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading === 'all' ? <Loader2 size={15} className="animate-spin" /> : <BellOff size={15} />}
            <span>{allUnsubscribed ? 'Unsubscribed from All' : 'Unsubscribe from All'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleUpdate(promotionalOptIn, restockOptIn, 'save')}
            disabled={loading !== null}
            className="bg-[#1A1A1A] text-white px-6 py-2.5 rounded-full text-sm font-medium hover:bg-black transition-colors flex items-center justify-center space-x-2 disabled:opacity-70"
          >
            {loading === 'save' && <Loader2 size={16} className="animate-spin" />}
            <span>Save Preferences</span>
          </button>
        </div>
      </div>
    </div>
  );
}
