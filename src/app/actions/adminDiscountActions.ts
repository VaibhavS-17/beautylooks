'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid discount code ID.');

const discountSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Code must be at least 2 characters.')
    .max(40, 'Code must be 40 characters or fewer.')
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, hyphens, and underscores.'),
  discount_percent: z.coerce
    .number()
    .finite()
    .min(1, 'Discount must be at least 1%.')
    .max(100, 'Discount cannot exceed 100%.'),
  valid_until: z.string().trim().max(64).nullable().optional(),
  usage_limit: z.coerce.number().int().positive().max(1_000_000).nullable().optional(),
  is_active: z.boolean(),
});

interface DiscountData {
  code: string;
  discount_percent: number;
  valid_until?: string | null;
  usage_limit?: number | null;
  is_active: boolean;
}

async function assertAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: 'Please sign in again.' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') return { ok: false as const, error: 'You need admin access for this action.' };
  return { ok: true as const, supabase };
}

export async function createDiscountCode(data: DiscountData) {
  const auth = await assertAdmin();
  if (!auth.ok) return { error: auth.error };

  const parsed = discountSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid discount code data.' };
  }

  const { error } = await auth.supabase.from('discount_codes').insert({
    code: parsed.data.code.toUpperCase(),
    discount_percent: parsed.data.discount_percent,
    valid_until: parsed.data.valid_until || null,
    usage_limit: parsed.data.usage_limit || null,
    is_active: parsed.data.is_active,
  });

  if (error) {
    if (error.code === '23505') {
      return { error: 'A discount code with this name already exists' };
    }
    return { error: "We couldn't create this coupon code. Please try again." };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/discounts');
  return { success: true };
}

export async function updateDiscountCode(id: string, data: DiscountData) {
  const auth = await assertAdmin();
  if (!auth.ok) return { error: auth.error };

  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) return { error: 'Invalid discount code ID.' };

  const parsed = discountSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid discount code data.' };
  }

  const { error } = await auth.supabase
    .from('discount_codes')
    .update({
      code: parsed.data.code.toUpperCase(),
      discount_percent: parsed.data.discount_percent,
      valid_until: parsed.data.valid_until || null,
      usage_limit: parsed.data.usage_limit || null,
      is_active: parsed.data.is_active,
    })
    .eq('id', idParsed.data);

  if (error) {
    if (error.code === '23505') {
      return { error: 'A discount code with this name already exists' };
    }
    return { error: "We couldn't update this coupon code. Please try again." };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/discounts');
  return { success: true };
}

export async function deleteDiscountCode(id: string) {
  const auth = await assertAdmin();
  if (!auth.ok) return { error: auth.error };

  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) return { error: 'Invalid discount code ID.' };

  const { error } = await auth.supabase.from('discount_codes').delete().eq('id', idParsed.data);

  if (error) return { error: "We couldn't delete this coupon code. Please try again." };

  revalidatePath('/admin');
  revalidatePath('/admin/discounts');
  return { success: true };
}
