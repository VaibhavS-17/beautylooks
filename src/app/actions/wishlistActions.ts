'use server';

import { createClient } from '@/lib/supabase/server';
import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid product ID.');
const uuidArraySchema = z.array(z.string().uuid()).max(200);

export async function syncWishlistWithDB(localProductIds: string[]) {
  const parsed = uuidArraySchema.safeParse(localProductIds);
  if (!parsed.success) {
    return { success: false, error: 'Please refresh and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Please sign in to continue.' };

  try {
    const { data: dbItems, error: fetchError } = await supabase
      .from('wishlist_items')
      .select('product_id')
      .eq('user_id', user.id);

    if (fetchError) throw fetchError;

    const dbProductIds = new Set(dbItems?.map((item) => item.product_id) || []);
    const itemsToAdd = parsed.data.filter((id) => !dbProductIds.has(id));

    if (itemsToAdd.length > 0) {
      const inserts = itemsToAdd.map((id) => ({
        user_id: user.id,
        product_id: id,
      }));
      const { error: insertError } = await supabase.from('wishlist_items').insert(inserts);
      if (insertError) throw insertError;
    }

    const allIds = Array.from(new Set([...Array.from(dbProductIds), ...parsed.data]));
    return { success: true, items: allIds };
  } catch (error: unknown) {
    console.error('Toggle Wishlist Error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred while updating your wishlist.',
    };
  }
}

export async function addWishlistItemToDB(productId: string) {
  const parsed = uuidSchema.safeParse(productId);
  if (!parsed.success) return { success: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false };

  const { error } = await supabase.from('wishlist_items').insert({
    user_id: user.id,
    product_id: parsed.data,
  });

  return { success: !error };
}

export async function removeWishlistItemFromDB(productId: string) {
  const parsed = uuidSchema.safeParse(productId);
  if (!parsed.success) return { success: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false };

  const { error } = await supabase
    .from('wishlist_items')
    .delete()
    .match({ user_id: user.id, product_id: parsed.data });

  return { success: !error };
}
