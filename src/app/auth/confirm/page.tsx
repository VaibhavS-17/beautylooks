import Link from 'next/link';
import Image from 'next/image';
import { KeyRound, MailCheck, AlertCircle } from 'lucide-react';
import type { Metadata } from 'next';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Confirm Request',
  description: 'Confirm your email link to continue.',
  ...NO_INDEX_METADATA,
};

const ALLOWED_TYPES = ['recovery', 'signup', 'email', 'email_change', 'invite', 'magiclink'] as const;
type AllowedOtpType = (typeof ALLOWED_TYPES)[number];

function sanitizeNextPath(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}

export default async function AuthConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string; next?: string }>;
}) {
  const params = await searchParams;
  const tokenHash = (params.token_hash || '').trim();
  const type = ALLOWED_TYPES.includes(params.type as AllowedOtpType)
    ? (params.type as AllowedOtpType)
    : null;

  const isRecovery = type === 'recovery';
  const defaultNext = isRecovery ? '/reset-password' : '/account';
  const nextPath = sanitizeNextPath(params.next, defaultNext);

  return (
    <div className="w-full min-h-screen flex items-center justify-center bg-primary px-4 py-12">
      <div className="w-full max-w-md bg-white border border-border rounded-2xl shadow-sm p-8 text-center space-y-6">
        <div className="flex justify-center">
          <div className="relative w-14 h-14 rounded-full overflow-hidden border border-accent/40 shadow-xs">
            <Image
              src="/images/brand/logo.png"
              alt="Beauty Looks Mumbai"
              fill
              className="object-cover"
            />
          </div>
        </div>

        {tokenHash && type ? (
          <>
            <div className="w-12 h-12 rounded-full bg-secondary border border-border flex items-center justify-center text-accent mx-auto">
              {isRecovery ? <KeyRound size={22} /> : <MailCheck size={22} />}
            </div>

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-widest text-accent font-medium">
                Account Verification
              </p>
              <h1 className="font-serif text-2xl font-normal text-text-main tracking-tight">
                {isRecovery ? 'Ready to Reset Password' : 'Confirm Your Email'}
              </h1>
              <p className="text-sm text-text-muted leading-relaxed">
                {isRecovery
                  ? 'Click the button below to securely verify your link and choose a new password.'
                  : 'Click the button below to verify your email address and continue to your account.'}
              </p>
            </div>

            {/* POST prevents email security scanners / link prefetchers from consuming the one-time token */}
            <form method="POST" action="/auth/confirm/verify" className="pt-2">
              <input type="hidden" name="token_hash" value={tokenHash} />
              <input type="hidden" name="type" value={type} />
              <input type="hidden" name="next" value={nextPath} />
              <button
                type="submit"
                className="w-full btn-primary py-3.5 text-xs uppercase tracking-[0.16em] font-semibold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              >
                {isRecovery ? 'Continue to Reset Password' : 'Confirm & Continue'}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mx-auto">
              <AlertCircle size={22} />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-2xl font-normal text-text-main tracking-tight">
                Invalid Link
              </h1>
              <p className="text-sm text-text-muted leading-relaxed">
                This verification link is incomplete or invalid. Please request a fresh link from the login page.
              </p>
            </div>
            <Link
              href="/login"
              className="w-full btn-primary py-3.5 text-xs uppercase tracking-[0.16em] font-semibold rounded-xl shadow-sm flex items-center justify-center"
            >
              Back to Sign In
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
