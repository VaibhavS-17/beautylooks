'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const reviewSchema = z.object({
  productId: z.string().uuid('Invalid product ID.'),
  rating: z.number().int().min(1, 'Rating must be between 1 and 5.').max(5, 'Rating must be between 1 and 5.'),
  comment: z.string().min(3, 'Please write a review comment (minimum 3 characters).').max(2000),
});

const uuidSchema = z.string().uuid('Invalid ID format.');

/**
 * Check review eligibility for current user asynchronously from the client,
 * keeping SSR/ISR pages completely static and fast.
 */
export async function checkReviewEligibility(productId: string) {
  const parsed = uuidSchema.safeParse(productId);
  if (!parsed.success) {
    return { canReview: false, hasReviewed: false, currentUserId: null };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { canReview: false, hasReviewed: false, currentUserId: null };
  }

  try {
    const [{ data: existingReview }, { data: eligibleOrders }] = await Promise.all([
      supabase
        .from('reviews')
        .select('id')
        .eq('user_id', user.id)
        .eq('product_id', parsed.data)
        .single(),
      supabase
        .from('order_items')
        .select(`
          id,
          orders!inner (
            user_id,
            status
          )
        `)
        .eq('product_id', parsed.data)
        .eq('orders.user_id', user.id)
        .in('orders.status', ['delivered', 'Delivered']),
    ]);

    return {
      canReview: (eligibleOrders && eligibleOrders.length > 0) || false,
      hasReviewed: !!existingReview,
      currentUserId: user.id,
    };
  } catch (err) {
    console.error('Error checking review eligibility:', err);
    return { canReview: false, hasReviewed: false, currentUserId: user.id };
  }
}

/**
 * Create a product review.
 * Only allows reviews from users who have a paid order (confirmed/shipped/delivered)
 * containing the target product, and who haven't already reviewed it.
 */
export async function createReview(data: {
  productId: string;
  rating: number;
  comment: string;
}) {
  const parsed = reviewSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check your review and try again.' };
  }

  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'You must be logged in to leave a review.' };
  }

  try {
    // Check if the user has already reviewed this product
    const { data: existingReview } = await supabase
      .from('reviews')
      .select('id')
      .eq('user_id', user.id)
      .eq('product_id', parsed.data.productId)
      .single();

    if (existingReview) {
      return { error: 'You have already reviewed this product.' };
    }

    // Verify user has purchased this product and order status is delivered
    const { data: eligibleOrders } = await supabase
      .from('order_items')
      .select(`
        id,
        orders!inner (
          user_id,
          status
        )
      `)
      .eq('product_id', parsed.data.productId)
      .eq('orders.user_id', user.id)
      .in('orders.status', ['delivered', 'Delivered']);

    if (!eligibleOrders || eligibleOrders.length === 0) {
      return { error: 'You can only write a review once your order for this product is delivered.' };
    }

    // Insert review
    const { error } = await supabase
      .from('reviews')
      .insert({
        user_id: user.id,
        product_id: parsed.data.productId,
        rating: parsed.data.rating,
        comment: parsed.data.comment.trim(),
      });

    if (error) {
      if (error.code === '23505') {
        return { error: 'You have already reviewed this product.' };
      }
      console.error('Create review error:', error);
      return { error: "We couldn't submit your review right now. Please try again." };
    }

    revalidatePath(`/products`);
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Create review exception:', err);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

/**
 * Delete the current user's review for a given product.
 */
export async function deleteReview(reviewId: string) {
  const parsed = uuidSchema.safeParse(reviewId);
  if (!parsed.success) {
    return { error: 'Could not find that review.' };
  }

  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'Please sign in to continue.' };
  }

  try {
    const { error } = await supabase
      .from('reviews')
      .delete()
      .eq('id', parsed.data)
      .eq('user_id', user.id);

    if (error) {
      console.error('Delete review error:', error);
      return { error: "We couldn't delete this review right now. Please try again." };
    }

    revalidatePath(`/products`);
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Delete review exception:', err);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

/**
 * Increment the helpful count for a specific review.
 * This is an unauthenticated action (any visitor can mark a review as helpful).
 * Anti-spam is handled client-side via localStorage.
 */
export async function incrementHelpfulCount(reviewId: string) {
  const parsed = uuidSchema.safeParse(reviewId);
  if (!parsed.success) {
    return { error: 'Could not find that review.' };
  }

  const ip = await getClientIp();
  const rl = await rateLimit(`helpful:${ip}:${parsed.data}`, 5, 60_000, { failClosed: true });
  if (!rl.success) return { error: 'Too many votes. Please try again later.' };

  const supabase = createAdminClient();

  try {
    const { error } = await supabase.rpc('increment_helpful_count', {
      review_id: parsed.data,
    });

    if (error) {
      console.error('Increment helpful count error:', error.code || error.message);
      return { error: "We couldn't save your vote right now. Please try again." };
    }

    return { success: true };
  } catch (err: unknown) {
    console.error('Increment helpful count exception:', err instanceof Error ? err.message : 'Unknown error');
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}
