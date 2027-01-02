'use server';

import { createClient } from '@/lib/supabase/server';
import { CartItem } from '@/lib/types';
import { z } from 'zod';

const cartItemsSchema = z
  .array(
    z.object({
      product: z
        .object({
          id: z.string().uuid('Invalid product ID'),
        })
        .passthrough(),
      quantity: z.number().int().min(1).max(99),
    })
  )
  .max(100);

const productIdsSchema = z.array(z.string().uuid()).max(100);

export async function syncCartWithDB(localItems: CartItem[]) {
  const parsed = cartItemsSchema.safeParse(localItems);
  if (!parsed.success) {
    return { success: false, error: 'Please refresh and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Please sign in to continue.' };

  try {
    const { data: dbCart, error: fetchError } = await supabase
      .from('carts')
      .select('items')
      .eq('user_id', user.id)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      throw fetchError;
    }

    let mergedItems = [...(parsed.data as unknown as CartItem[])];

    if (dbCart?.items) {
      const dbItems = dbCart.items as CartItem[];
      const localProductIds = new Set(mergedItems.map((item) => item.product.id));
      const missingFromLocal = dbItems.filter((item) => !localProductIds.has(item.product.id));
      mergedItems = [...mergedItems, ...missingFromLocal].slice(0, 100);
    }

    const { error: upsertError } = await supabase.from('carts').upsert(
      {
        user_id: user.id,
        items: mergedItems,
      },
      { onConflict: 'user_id' }
    );

    if (upsertError) throw upsertError;

    return { success: true, items: mergedItems };
  } catch (error: unknown) {
    console.error('Add to Cart Error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred while updating your cart.',
    };
  }
}

export async function updateCartInDB(items: CartItem[]) {
  const parsed = cartItemsSchema.safeParse(items);
  if (!parsed.success) return { success: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false };

  const { error } = await supabase.from('carts').upsert(
    {
      user_id: user.id,
      items: parsed.data,
    },
    { onConflict: 'user_id' }
  );

  return { success: !error };
}

export async function checkCartStock(
  productIds: string[]
): Promise<{ success: boolean; stockMap?: Record<string, number>; error?: string }> {
  if (!productIds.length) return { success: true, stockMap: {} };

  const parsed = productIdsSchema.safeParse(productIds);
  if (!parsed.success) {
    return { success: false, error: 'Please refresh your bag and try again.' };
  }

  try {
    const supabase = await createClient();
    const { data: products, error } = await supabase
      .from('products')
      .select('id, stock_quantity')
      .in('id', parsed.data)
      .eq('is_active', true);

    if (error) throw error;

    const stockMap: Record<string, number> = {};
    products?.forEach((p) => {
      stockMap[p.id] = p.stock_quantity;
    });

    return { success: true, stockMap };
  } catch (error) {
    console.error('Failed to check cart stock:', error);
    return { success: false, error: "Couldn't check availability right now. Please try again." };
  }
}
