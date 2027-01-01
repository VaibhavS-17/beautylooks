import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getClientIp, rateLimit } from '@/lib/rate-limit';

const otpVerifySchema = z.object({
  token_hash: z.string().trim().min(1).max(512),
  type: z.enum(['recovery', 'signup', 'email', 'email_change', 'invite', 'magiclink']),
  next: z.string().optional(),
});

function sanitizeNextPath(raw: string | undefined, type: string): string {
  const fallback = type === 'recovery' ? '/reset-password' : '/account';
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}

export async function POST(request: Request) {
  const { origin } = new URL(request.url);

  try {
    const ip = await getClientIp();
    const rl = await rateLimit(`confirmOtp:${ip}`, 10, 60_000, { failClosed: true });
    if (!rl.success) {
      return NextResponse.redirect(`${origin}/login?error=too_many_requests`, 303);
    }

    const formData = await request.formData();
    const parsed = otpVerifySchema.safeParse({
      token_hash: formData.get('token_hash'),
      type: formData.get('type'),
      next: typeof formData.get('next') === 'string' ? formData.get('next') : undefined,
    });

    if (!parsed.success) {
      return NextResponse.redirect(`${origin}/login?error=auth`, 303);
    }

    const next = sanitizeNextPath(parsed.data.next, parsed.data.type);
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: parsed.data.token_hash,
      type: parsed.data.type,
    });

    if (error) {
      console.error('[AuthConfirm] verifyOtp failed:', error.code || error.message);
      return NextResponse.redirect(`${origin}/login?error=otp_expired`, 303);
    }

    return NextResponse.redirect(`${origin}${next}`, 303);
  } catch (err) {
    console.error('[AuthConfirm] unexpected error:', err instanceof Error ? err.message : 'Unknown error');
    return NextResponse.redirect(`${origin}/login?error=auth`, 303);
  }
}
