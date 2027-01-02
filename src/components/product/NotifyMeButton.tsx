'use client';

import React, { useState } from 'react';
import { Bell, Check, Loader2 } from 'lucide-react';
import { subscribeRestockNotification } from '@/app/actions/notificationActions';
import { toast } from 'react-hot-toast';

interface NotifyMeButtonProps {
  productId: string;
  defaultEmail?: string;
  className?: string;
}

export function NotifyMeButton({ productId, defaultEmail = '', className = '' }: NotifyMeButtonProps) {
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [isExpanding, setIsExpanding] = useState(false);
  const [loading, setLoading] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState('');

  const handleSubscribe = async (emailToUse: string) => {
    if (!emailToUse || !emailToUse.includes('@')) {
      setError('Please enter a valid email');
      return;
    }

    if (whatsappOptIn && phone.replace(/\D/g, '').length < 10) {
      setError('Enter a valid 10-digit WhatsApp number');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await subscribeRestockNotification({
        productId,
        email: emailToUse,
        phone: whatsappOptIn ? phone.trim() : undefined,
        whatsappOptIn,
      });
      if (res.success) {
        setSubscribed(true);
        setIsExpanding(false);
        toast.success("We'll notify you as soon as this item is back in stock!", { duration: 4000 });
      } else {
        setError(res.error || 'Could not sign you up right now. Please try again.');
        toast.error(res.error || 'Could not sign you up right now. Please try again.');
      }
    } catch {
      setError('Could not sign you up right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClick = () => {
    if (subscribed) return;
    setIsExpanding(true);
  };

  if (subscribed) {
    return (
      <span className={`inline-flex items-center space-x-1 text-[11px] font-semibold text-emerald-600 ${className}`}>
        <Check size={12} />
        <span>Subscribed for Restock</span>
      </span>
    );
  }

  if (isExpanding) {
    return (
      <div className={`mt-1.5 flex flex-col space-y-1.5 ${className}`}>
        <div className="flex items-center space-x-1">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleSubscribe(email);
              }
            }}
            placeholder="Enter email..."
            required
            className="w-36 text-[11px] px-2 py-1 border border-border rounded focus:outline-none focus:border-[#C9A94E] bg-white text-text-main"
          />
          <button
            type="button"
            onClick={() => handleSubscribe(email)}
            disabled={loading}
            className="px-2.5 py-1 bg-[#C9A94E] text-white text-[11px] font-medium rounded hover:bg-[#b0923e] transition-colors flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            {loading ? <Loader2 size={10} className="animate-spin" /> : 'Submit'}
          </button>
        </div>
        <label className="flex items-center gap-1.5 text-[10px] text-text-muted cursor-pointer">
          <input
            type="checkbox"
            checked={whatsappOptIn}
            onChange={(e) => setWhatsappOptIn(e.target.checked)}
            className="rounded border-border accent-[#25D366]"
          />
          <span>Also notify me on WhatsApp</span>
        </label>
        {whatsappOptIn && (
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="WhatsApp number (+91)"
            className="w-48 text-[11px] px-2 py-1 border border-border rounded focus:outline-none focus:border-[#25D366] bg-white text-text-main"
          />
        )}
        {error && <span className="text-[10px] text-red-500">{error}</span>}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className={`mt-1.5 flex items-center space-x-1 text-[11px] font-semibold text-accent hover:text-accent/80 transition-colors ${className}`}
    >
      {loading ? <Loader2 size={12} className="animate-spin" /> : <Bell size={12} />}
      <span>Notify Me</span>
    </button>
  );
}
