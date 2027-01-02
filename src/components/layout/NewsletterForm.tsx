'use client';

import React, { useState } from 'react';
import { Loader2, Check } from 'lucide-react';
import { subscribeNewsletter } from '@/app/actions/emailPreferenceActions';

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSubscribed(false);

    const res = await subscribeNewsletter(email);
    if (!res.success) {
      setError(res.error || 'Could not subscribe. Please try again.');
    } else {
      setSubscribed(true);
      setEmail('');
    }
    setLoading(false);
  };

  return (
    <div className="space-y-2.5">
      <form onSubmit={handleSubmit} className="flex space-x-2">
        <input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(null);
            if (subscribed) setSubscribed(false);
          }}
          placeholder="Enter your email"
          aria-label="Email address for newsletter"
          className="flex-1 bg-brand-dark border border-primary/20 px-4 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-accent text-primary placeholder:text-primary/50"
          required
          disabled={loading}
          suppressHydrationWarning
        />
        <button
          type="submit"
          disabled={loading}
          className="bg-accent text-brand-dark px-4 py-2 text-xs font-semibold uppercase tracking-widest hover:bg-accent-light transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark disabled:opacity-70 inline-flex items-center justify-center min-w-[72px]"
          suppressHydrationWarning
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : 'Join'}
        </button>
      </form>

      {error && (
        <p className="text-xs text-red-400" role="alert">
          {error}
        </p>
      )}

      {subscribed && (
        <p className="text-xs text-emerald-400 flex items-center gap-1.5" role="status">
          <Check size={13} />
          <span>Thanks for subscribing! You can unsubscribe anytime.</span>
        </p>
      )}
    </div>
  );
}
