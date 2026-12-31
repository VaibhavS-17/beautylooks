'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { z } from 'zod';

const validateDiscountSchema = z.object({
  code: z.string().trim().min(1, 'Discount code is required').max(40, 'Invalid discount code'),
});

export async function validateDiscountCode(code: string) {
  const parsed = validateDiscountSchema.safeParse({ code });
  if (!parsed.success) {
    return { error: 'Invalid discount code' };
  }

  const ip = await getClientIp();
  const rl = await rateLimit(`discount:${ip}`, 15, 60_000, { failClosed: true });
  if (!rl.success) {
    return { error: 'Too many coupon attempts. Please try again shortly.' };
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('discount_codes')
    .select('code, discount_percent, valid_until, usage_limit, usage_count, is_active')
    .eq('code', parsed.data.code.toUpperCase())
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data) {
    return { error: 'Invalid or expired discount code' };
  }

  if (data.usage_limit && (data.usage_count ?? 0) >= data.usage_limit) {
    return { error: 'This discount code has reached its usage limit' };
  }

  if (data.valid_until && new Date(data.valid_until) < new Date()) {
    return { error: 'This discount code has expired' };
  }

  // Return only minimal fields required by checkout UI
  return {
    success: true,
    discount: {
      code: data.code,
      discount_percent: Number(data.discount_percent),
    },
  };
}
