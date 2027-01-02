import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import {
  getEmailPreferencesByEmail,
  maskEmail,
  verifyUnsubscribeToken,
} from '@/lib/emailPreferences';
import UnsubscribeClient from './UnsubscribeClient';

export const metadata: Metadata = {
  title: 'Email Preferences | Beauty Looks Mumbai',
  description: 'Manage your notification and promotional email preferences.',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const verified = verifyUnsubscribeToken(token);

  if (!verified || !token) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-white">
        <div className="max-w-md w-full bg-[#FCFBF9] border border-[#EFECE6] rounded-2xl p-8 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mx-auto">
            <AlertCircle size={22} />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1A1A1A]">
            Invalid or Expired Link
          </h1>
          <p className="text-sm text-[#706A60] leading-relaxed">
            This unsubscribe link is no longer valid. If you have an account, you can manage your email preferences directly from your profile settings.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              href="/account/profile"
              className="bg-[#1A1A1A] text-white px-6 py-2.5 rounded-full text-sm font-medium hover:bg-black transition-colors"
            >
              Go to Account Settings
            </Link>
            <Link
              href="/"
              className="border border-[#EFECE6] bg-white text-[#1A1A1A] px-6 py-2.5 rounded-full text-sm font-medium hover:border-[#9A7B2F] transition-colors"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const prefs = await getEmailPreferencesByEmail(verified.email);

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-white">
      <div className="max-w-lg w-full">
        <UnsubscribeClient
          token={token}
          maskedEmail={maskEmail(verified.email)}
          initialPromotionalOptIn={prefs.promotional_opt_in}
          initialRestockOptIn={prefs.restock_opt_in}
          highlightCategory={verified.category}
        />
      </div>
    </main>
  );
}
