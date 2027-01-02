'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bell, Mail, Check, Loader2, BellOff, AlertCircle } from 'lucide-react';
import { updatePreferencesByToken } from '@/app/actions/emailPreferenceActions';

interface UnsubscribeClientProps {
  token: string;
  maskedEmail: string;
  initialPromotionalOptIn: boolean;
  initialRestockOptIn: boolean;
  highlightCategory: 'restock' | 'promotional' | 'all';
}

export default function UnsubscribeClient({
  token,
  maskedEmail,
  initialPromotionalOptIn,
  initialRestockOptIn,
  highlightCategory,
}: UnsubscribeClientProps) {
  const [promotionalOptIn, setPromotionalOptIn] = useState(initialPromotionalOptIn);
  const [restockOptIn, setRestockOptIn] = useState(initialRestockOptIn);
  const [loading, setLoading] = useState<'save' | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSave = async (nextPromo: boolean, nextRestock: boolean, mode: 'save' | 'all') => {
    setLoading(mode);
    setError(null);
    setMessage(null);

    const res = await updatePreferencesByToken({
      token,
      promotionalOptIn: nextPromo,
      restockOptIn: nextRestock,
    });

    if (!res.success) {
      setError(res.error || 'Could not update your preferences. Please try again.');
    } else {
      setPromotionalOptIn(nextPromo);
      setRestockOptIn(nextRestock);
      if (!nextPromo && !nextRestock) {
        setMessage('You have been unsubscribed from all notifications and promotional emails.');
      } else {
        setMessage('Your email preferences have been updated.');
      }
    }

    setLoading(null);
  };

  const allUnsubscribed = !promotionalOptIn && !restockOptIn;

  return (
    <div className="bg-[#FCFBF9] border border-[#EFECE6] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
      <div className="text-center space-y-2 border-b border-[#EFECE6] pb-6">
        <div className="w-12 h-12 rounded-full bg-[#F9F7F3] border border-[#C9A94E30] flex items-center justify-center text-[#9A7B2F] mx-auto">
          {allUnsubscribed ? <BellOff size={22} /> : <Mail size={22} />}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1A]">
          Email Preferences
        </h1>
        <p className="text-sm text-[#706A60]">
          Managing preferences for <span className="font-medium text-[#1A1A1A]">{maskedEmail}</span>
        </p>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 p-3.5 rounded-xl text-sm border border-red-200 flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="bg-green-50 text-green-800 p-3.5 rounded-xl text-sm border border-green-200 flex items-center gap-2">
          <Check size={16} className="shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="space-y-4">
        <label
          className={`flex items-start justify-between gap-4 p-4 rounded-xl border bg-white cursor-pointer transition-colors ${
            highlightCategory === 'restock' ? 'border-[#C9A94E]' : 'border-[#EFECE6] hover:border-[#C9A94E60]'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#F9F7F3] flex items-center justify-center text-[#9A7B2F] shrink-0 mt-0.5">
              <Bell size={16} />
            </div>
            <div>
              <span className="block text-sm font-semibold text-[#1A1A1A]">
                Back-in-Stock Notifications
              </span>
              <span className="block text-xs text-[#706A60] mt-0.5">
                Email alerts when out-of-stock products you asked to track become available again.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={restockOptIn}
            onChange={(e) => {
              setRestockOptIn(e.target.checked);
              setMessage(null);
            }}
            className="mt-1 h-4 w-4 accent-[#9A7B2F] rounded cursor-pointer shrink-0"
          />
        </label>

        <label
          className={`flex items-start justify-between gap-4 p-4 rounded-xl border bg-white cursor-pointer transition-colors ${
            highlightCategory === 'promotional' ? 'border-[#C9A94E]' : 'border-[#EFECE6] hover:border-[#C9A94E60]'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#F9F7F3] flex items-center justify-center text-[#9A7B2F] shrink-0 mt-0.5">
              <Mail size={16} />
            </div>
            <div>
              <span className="block text-sm font-semibold text-[#1A1A1A]">
                Promotional &amp; Newsletter Emails
              </span>
              <span className="block text-xs text-[#706A60] mt-0.5">
                New launches, seasonal offers, exclusive discounts, and beauty tips.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={promotionalOptIn}
            onChange={(e) => {
              setPromotionalOptIn(e.target.checked);
              setMessage(null);
            }}
            className="mt-1 h-4 w-4 accent-[#9A7B2F] rounded cursor-pointer shrink-0"
          />
        </label>
      </div>

      <p className="text-xs text-[#706A60] bg-[#F9F7F3] border border-[#EFECE6] rounded-xl p-3.5 leading-relaxed">
        Essential transactional emails (order confirmations, shipping updates, delivery notices, and payment receipts) will still be sent regardless of these settings.
      </p>

      <div className="flex flex-col sm:flex-row gap-3 pt-2">
        <button
          type="button"
          onClick={() => handleSave(promotionalOptIn, restockOptIn, 'save')}
          disabled={loading !== null}
          className="flex-1 bg-[#1A1A1A] text-white px-6 py-3 rounded-full text-sm font-medium hover:bg-black transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading === 'save' && <Loader2 size={16} className="animate-spin" />}
          <span>Save Preferences</span>
        </button>

        <button
          type="button"
          onClick={() => handleSave(false, false, 'all')}
          disabled={loading !== null || allUnsubscribed}
          className="flex-1 border border-red-200 bg-red-50 text-red-700 px-6 py-3 rounded-full text-sm font-medium hover:bg-red-100 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading === 'all' && <Loader2 size={16} className="animate-spin" />}
          <span>Unsubscribe from All</span>
        </button>
      </div>

      <div className="text-center pt-2">
        <Link
          href="/"
          className="text-xs font-medium text-[#9A7B2F] hover:text-[#1A1A1A] transition-colors underline underline-offset-4"
        >
          Return to Beauty Looks Mumbai
        </Link>
      </div>
    </div>
  );
}
