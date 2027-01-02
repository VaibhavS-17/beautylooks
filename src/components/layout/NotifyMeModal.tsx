'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Bell, Check, Mail, Loader2 } from 'lucide-react';
// WhatsApp automation temporarily disabled — re-enable later
// import { MessageCircle } from 'lucide-react';
import { subscribeRestockNotification } from '@/app/actions/notificationActions';
import { useNotificationStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { lockScroll, unlockScroll } from '@/lib/scrollLock';

interface NotifyMeModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
}

export default function NotifyMeModal({ isOpen, onClose, productId, productName }: NotifyMeModalProps) {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [error, setError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSessionEmail, setIsSessionEmail] = useState(false);

  const addRequest = useNotificationStore((s) => s.addRequest);
  const isSubscribed = useNotificationStore((s) => s.isSubscribed);
  const modalRef = useRef<HTMLDivElement>(null);

  // Auto-fill email from active session
  useEffect(() => {
    if (!isOpen) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) {
        setEmail(user.email);
        setIsSessionEmail(true);
      }
    });
  }, [isOpen]);

  const handleClose = useCallback(() => {
    setEmail('');
    setPhone('');
    setWhatsappOptIn(false);
    setError('');
    setIsSuccess(false);
    setIsSubmitting(false);
    setIsSessionEmail(false);
    onClose();
  }, [onClose]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  useEffect(() => {
    if (isOpen) {
      lockScroll();
      // Focus email input or close button
      const timer = setTimeout(() => {
        const input = document.getElementById('notify-email');
        if (input) input.focus();
      }, 100);
      return () => {
        unlockScroll();
        clearTimeout(timer);
      };
    } else {
      unlockScroll();
    }
  }, [isOpen]);

  const handleTabKey = (e: React.KeyboardEvent) => {
    if (!modalRef.current) return;
    
    const focusableElements = modalRef.current.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input, select'
    );
    
    if (focusableElements.length === 0) return;
    
    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

    if (e.key === 'Tab') {
      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          lastElement.focus();
          e.preventDefault();
        }
      } else {
        if (document.activeElement === lastElement) {
          firstElement.focus();
          e.preventDefault();
        }
      }
    }
  };

  // Auto-close after success
  useEffect(() => {
    if (!isSuccess) return;

    const timer = setTimeout(() => {
      handleClose();
    }, 2500);

    return () => clearTimeout(timer);
  }, [isSuccess, handleClose]);

  const validateEmail = (value: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    if (!validateEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (whatsappOptIn && phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit WhatsApp number.');
      return;
    }

    // Check if already subscribed locally without adding a new WhatsApp opt-in
    if (!whatsappOptIn && isSubscribed(productId, email)) {
      setIsSuccess(true);
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await subscribeRestockNotification({
        productId,
        email: email.trim(),
        phone: whatsappOptIn ? phone.trim() : undefined,
        whatsappOptIn,
      });

      if (result.success) {
        addRequest(productId, productName, email.trim());
        setIsSuccess(true);
      } else {
        setError(result.error || 'Failed to subscribe. Please try again.');
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center px-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Notify me when available"
      onKeyDown={handleTabKey}
      ref={modalRef}
    >
      <div
        className="absolute inset-0"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full mx-auto relative animate-scale-in z-10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="Close modal"
        >
          <X className="w-5 h-5 text-text-muted" />
        </button>

        {isSuccess ? (
          /* Success State */
          <div className="flex flex-col items-center text-center py-4">
            <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mb-5">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <p className="text-sm text-text-muted leading-relaxed max-w-xs">
              We&apos;ll notify you when{' '}
              <span className="font-semibold text-text-main">{productName}</span>{' '}
              is back in stock!
            </p>
          </div>
        ) : (
          /* Form State */
          <div className="flex flex-col items-center">
            {/* Bell Icon */}
            <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center mb-5">
              <Bell className="w-6 h-6 text-accent" />
            </div>

            {/* Heading */}
            <h2 className="font-display text-xl font-semibold text-text-main mb-1 text-center">
              Get Notified When Available
            </h2>

            {/* Product Name */}
            <p className="text-sm text-text-muted mb-6 text-center">{productName}</p>

            {/* Form */}
            <form onSubmit={handleSubmit} className="w-full space-y-4">
              <div>
                <label
                  htmlFor="notify-email"
                  className="block text-xs font-bold uppercase tracking-widest text-text-muted mb-2"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted/50" />
                  <input
                    id="notify-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="your@email.com"
                    disabled={isSubmitting}
                    readOnly={isSessionEmail}
                    className={`w-full border border-border rounded-xl pl-10 pr-4 py-3 text-sm focus:ring-2 focus:ring-accent/30 focus:border-accent outline-none transition-all disabled:opacity-60 ${isSessionEmail ? 'bg-green-50/50 border-green-200' : ''}`}
                  />
                  {isSessionEmail && (
                    <Check className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-green-600" />
                  )}
                </div>
                {isSessionEmail && (
                  <p className="text-[10px] text-green-600 mt-1">Auto-filled from your account</p>
                )}
                {error && (
                  <p className="text-xs text-red-500 mt-1.5">{error}</p>
                )}
              </div>

              {/* WhatsApp automation temporarily disabled — re-enable later
              <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2.5">
                <label className="flex items-start gap-2.5 text-xs text-text-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappOptIn}
                    onChange={(e) => {
                      setWhatsappOptIn(e.target.checked);
                      if (error) setError('');
                    }}
                    disabled={isSubmitting}
                    className="mt-0.5 rounded border-border accent-[#25D366]"
                  />
                  <span className="leading-relaxed">
                    <span className="font-semibold">Also notify me on WhatsApp</span>{' '}
                    <span className="text-text-muted">(optional)</span>
                  </span>
                </label>
                {whatsappOptIn && (
                  <div className="relative">
                    <MessageCircle className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#25D366]" />
                    <input
                      id="notify-whatsapp-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="10-digit WhatsApp number"
                      disabled={isSubmitting}
                      className="w-full bg-white border border-border rounded-xl pl-10 pr-4 py-2.5 text-sm focus:ring-2 focus:ring-[#25D366]/30 focus:border-[#25D366] outline-none transition-all disabled:opacity-60"
                    />
                  </div>
                )}
              </div>
              */}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 bg-accent text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-black transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                {isSubmitting ? 'Subscribing...' : 'Notify Me'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
