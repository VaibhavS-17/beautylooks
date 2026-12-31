import 'server-only';

import { headers } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';

export async function getClientIp(): Promise<string> {
  try {
    const h = await headers();
    return (
      h.get('x-real-ip')?.trim() ||
      h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown'
    );
  } catch {
    return 'unknown';
  }
}

export async function rateLimit(
  key: string,
  limit: number = 10,
  windowMs: number = 60_000,
  options: { failClosed?: boolean } = {}
): Promise<{ success: boolean; remaining: number }> {
  const failClosed = options.failClosed ?? true;

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    if (process.env.NODE_ENV === 'production' && failClosed) {
      console.error('Rate limiting unavailable in production: SUPABASE_SERVICE_ROLE_KEY not set.');
      return { success: false, remaining: 0 };
    }
    console.warn('Rate limiting bypassed in non-production: SUPABASE_SERVICE_ROLE_KEY not set.');
    return { success: true, remaining: 99 };
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_ms: windowMs,
    });

    if (error) {
      console.error('Rate limit RPC error:', error);
      return failClosed
        ? { success: false, remaining: 0 }
        : { success: true, remaining: 99 };
    }

    return {
      success: data?.allowed ?? !failClosed,
      remaining: data?.remaining ?? 0,
    };
  } catch (err) {
    console.error('Rate limit exception:', err);
    return failClosed
      ? { success: false, remaining: 0 }
      : { success: true, remaining: 99 };
  }
}
