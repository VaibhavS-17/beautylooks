'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { validateDiscountCode } from './discountActions';
import Razorpay from 'razorpay';
import crypto from 'crypto';
// WhatsApp automation temporarily disabled — re-enable later
// import { notifyOrderConfirmed, notifyOrderStatusChange } from '@/lib/whatsapp/service';
import { sendOrderConfirmedEmail, sendOrderStatusEmail } from '@/lib/emailService';
import { getVerifiedCartSessionId, markCartConverted } from '@/lib/cart-session';

function getRazorpayInstance() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new Error('Missing Razorpay credentials: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set.');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().uuid('Invalid product ID'),
        quantity: z.number().int().min(1).max(99),
      })
    )
    .min(1, 'Order must contain at least one item')
    .max(50, 'Too many items in order'),
  shippingAddress: z.object({
    fullName: z.string().trim().min(1, 'Full name is required').max(100),
    phone: z.string().trim().min(10, 'Contact number is required').max(15),
    email: z.string().trim().email('Valid email is required').max(254),
    addressLine1: z.string().trim().min(1, 'Address Line 1 is required').max(200),
    addressLine2: z.string().trim().max(200).optional().or(z.literal('')),
    city: z.string().trim().min(1, 'City is required').max(100),
    state: z.string().trim().min(1, 'State is required').max(100),
    pincode: z.string().trim().min(6, 'Pincode is required').max(10),
  }),
  paymentMethod: z.enum(['upi', 'standard']),
  discountCode: z.string().trim().max(40).optional(),
  expectedTotal: z.number().finite().min(0).max(10_000_000),
  cartSessionId: z.string().uuid().optional().nullable(),
});

export async function createRazorpayOrder(data: {
  items: Array<{ productId: string; quantity: string | number }>;
  shippingAddress: Record<string, unknown>;
  paymentMethod: 'upi' | 'standard';
  discountCode?: string;
  expectedTotal: number;
  cartSessionId?: string | null;
}) {
  const supabase = await createClient();
  let stockReserved = false;
  const itemsForReserve: Array<{ product_id: string; quantity: number }> = [];
  let adminClient: ReturnType<typeof createAdminClient> | null = null;

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const ip = await getClientIp();

    // 1. Rate Limiting (per IP + user/guest so one attacker cannot DoS all guests)
    const rl = await rateLimit(
      `createRazorpayOrder:${ip}:${user?.id || 'guest'}`,
      5,
      60_000,
      { failClosed: true }
    );
    if (!rl.success) {
      return { success: false, error: 'Too many requests. Please try again later.' };
    }

    // 2. Validate input schema
    const rawData = {
      items: data.items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity) })),
      shippingAddress: data.shippingAddress,
      paymentMethod: data.paymentMethod,
      discountCode: data.discountCode,
      expectedTotal: data.expectedTotal,
      cartSessionId: data.cartSessionId || null,
    };
    const parsed = createOrderSchema.safeParse(rawData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Please check your delivery details and try again.' };
    }

    // Aggregate duplicate productIds so stock checks & order items are deterministic
    const qtyByProduct = new Map<string, number>();
    for (const item of parsed.data.items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    }
    const aggregatedItems = Array.from(qtyByProduct.entries()).map(([productId, quantity]) => ({
      productId,
      quantity,
    }));

    // 3. Calculate true total amount server-side and atomically reserve stock
    const productIds = aggregatedItems.map((item) => item.productId);
    const { data: products } = await supabase
      .from('products')
      .select('id, name, price, sale_price, stock_quantity')
      .in('id', productIds)
      .eq('is_active', true);

    let calculatedTotal = 0;

    for (const item of aggregatedItems) {
      const product = products?.find((p) => p.id === item.productId);
      if (!product) return { success: false, error: 'Product not found.' };

      const unitPrice = product.sale_price ?? product.price ?? 0;
      calculatedTotal += unitPrice * item.quantity;
      itemsForReserve.push({ product_id: item.productId, quantity: item.quantity });
    }

    // Atomically reserve stock
    adminClient = createAdminClient();
    const { data: reserveData, error: reserveError } = await adminClient.rpc('atomic_reserve_stock', {
      items: itemsForReserve,
    });

    if (reserveError) {
      console.error('Stock Reservation RPC Error:', reserveError);
      return {
        success: false,
        error: 'Unable to reserve stock right now. Please try again later.',
      };
    }

    if (!reserveData?.success) {
      const outOfStockItems: Array<{ productId: string; name: string; available: number }> = [];

      if (reserveData?.failed_items && Array.isArray(reserveData.failed_items)) {
        for (const failed of reserveData.failed_items) {
          const product = products?.find((p) => p.id === failed.product_id);
          outOfStockItems.push({
            productId: failed.product_id,
            name: product?.name || 'Unknown Product',
            available: failed.available ?? 0,
          });
        }
      } else {
        for (const item of aggregatedItems) {
          const product = products?.find((p) => p.id === item.productId);
          if (product && product.stock_quantity < item.quantity) {
            outOfStockItems.push({
              productId: item.productId,
              name: product.name || 'Unknown Product',
              available: product.stock_quantity,
            });
          }
        }
      }

      const itemNames = outOfStockItems.map((i) =>
        i.available === 0 ? i.name : `${i.name} (only ${i.available} left)`
      );
      const errorMsg =
        outOfStockItems.length > 0
          ? `The following items are out of stock: ${itemNames.join(', ')}. Please remove them to continue.`
          : 'Insufficient stock for one or more items. Another customer may have just purchased it.';

      return { success: false, error: errorMsg, outOfStockItems };
    }

    stockReserved = true;

    const shippingCharge = calculatedTotal >= 499 ? 0 : 49;
    const baseFinal = calculatedTotal + shippingCharge;

    // Apply Coupon Code if valid
    let couponDiscountAmount = 0;
    let validatedCouponCode: string | null = null;
    if (parsed.data.discountCode) {
      const discountCheck = await validateDiscountCode(parsed.data.discountCode);
      if (discountCheck.success && discountCheck.discount) {
        couponDiscountAmount = baseFinal * (discountCheck.discount.discount_percent / 100);
        validatedCouponCode = discountCheck.discount.code;
      }
    }

    // 4. Apply 2% discount for UPI
    let finalAmount = Math.max(0, baseFinal - couponDiscountAmount);
    if (parsed.data.paymentMethod === 'upi') {
      const upiDiscount = finalAmount * 0.02;
      finalAmount = Math.max(0, finalAmount - upiDiscount);
    }

    // Price Mismatch Guard (tolerance within 1 INR for floating point rounding)
    if (Math.abs(finalAmount - parsed.data.expectedTotal) > 1) {
      await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
      stockReserved = false;
      return {
        success: false,
        error: 'A product price in your bag was just updated. Please refresh your bag to see the latest total.',
      };
    }

    const amountInPaise = Math.round(finalAmount * 100);
    const isFreeOrder = amountInPaise === 0;

    if (!isFreeOrder && amountInPaise < 100) {
      await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
      stockReserved = false;
      return {
        success: false,
        error: 'The minimum online payment is ₹1. Please add an item or remove the coupon.',
      };
    }

    // 5. Create Razorpay Order (skip for 100% discounted ₹0 orders)
    let razorpayOrderId: string | null = null;
    if (!isFreeOrder) {
      const rpOrder = await getRazorpayInstance().orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt: `receipt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      });

      if (!rpOrder || !rpOrder.id) {
        await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
        stockReserved = false;
        return { success: false, error: "We couldn't start your payment right now. Please try again in a moment." };
      }
      razorpayOrderId = rpOrder.id;
    }

    // 6. Ensure profile exists for logged-in users (orders.user_id references profiles.id)
    if (user) {
      const { error: profileError } = await adminClient.from('profiles').upsert(
        {
          id: user.id,
          full_name:
            user.user_metadata?.full_name ||
            parsed.data.shippingAddress.fullName ||
            user.email?.split('@')[0] ||
            'User',
          phone: user.user_metadata?.phone || parsed.data.shippingAddress.phone || null,
          avatar_url: user.user_metadata?.avatar_url || null,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      if (profileError) {
        console.error('Ensure Profile Error:', profileError);
      }
    }

    // Create order in DB (user_id strictly from verified supabase.auth.getUser())
    const { data: order, error: orderError } = await adminClient
      .from('orders')
      .insert({
        user_id: user?.id || null,
        status: isFreeOrder ? 'confirmed' : 'pending',
        total_amount: finalAmount,
        shipping_address: parsed.data.shippingAddress,
        razorpay_order_id: razorpayOrderId,
      })
      .select('id')
      .single();

    if (orderError || !order) {
      console.error('Create Order DB Error:', orderError);
      await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
      stockReserved = false;
      return {
        success: false,
        error: "We couldn't place your order right now. Your payment hasn't been taken — please try again.",
      };
    }
    
    // 7. Insert order items
    if (products && products.length > 0) {
      const orderItemsToInsert = aggregatedItems.map((item) => {
        const product = products.find((p) => p.id === item.productId);
        return {
          order_id: order.id,
          product_id: item.productId,
          quantity: item.quantity,
          unit_price: product?.sale_price ?? product?.price ?? 0,
        };
      });
      const { error: itemsError } = await adminClient.from('order_items').insert(orderItemsToInsert);
      if (itemsError) {
        console.error('Insert Order Items Error:', itemsError);
        await adminClient.from('orders').delete().eq('id', order.id);
        await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
        stockReserved = false;
        return {
          success: false,
          error: "We couldn't finish saving your order details. Please try again.",
        };
      }
    }

    // 8. Atomically consume discount code (prevents concurrent overuse past usage_limit)
    if (validatedCouponCode && couponDiscountAmount > 0) {
      const { data: consumed, error: consumeError } = await adminClient.rpc(
        'consume_discount_code',
        { p_code: validatedCouponCode }
      );
      if (consumeError || !consumed) {
        await adminClient.from('orders').delete().eq('id', order.id);
        await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
        stockReserved = false;
        return {
          success: false,
          error: 'This coupon code has expired or reached its usage limit.',
        };
      }
    }

    // 9. Mark verified abandoned cart session cookie as converted (never trust raw client sessionId)
    const verifiedSessionId = await getVerifiedCartSessionId();
    if (verifiedSessionId) {
      await markCartConverted(verifiedSessionId, order.id);
    }

    if (isFreeOrder) {
      await sendOrderConfirmedEmail(order.id).catch((err) =>
        console.error('[EmailService] Free order confirmation error:', err)
      );
      // WhatsApp automation temporarily disabled — re-enable later
      // await notifyOrderConfirmed(order.id).catch((err) =>
      //   console.error('[WhatsApp] Free order confirmation error:', err)
      // );
      revalidatePath('/', 'layout');
      return {
        success: true,
        freeOrder: true,
        orderId: order.id,
        razorpayOrderId: null,
        amount: 0,
        discountApplied: parsed.data.paymentMethod === 'upi',
      };
    }

    return {
      success: true,
      freeOrder: false,
      orderId: order.id,
      razorpayOrderId,
      amount: amountInPaise,
      discountApplied: parsed.data.paymentMethod === 'upi',
      keyId: process.env.RAZORPAY_KEY_ID!.trim(),
    };
  } catch (error: unknown) {
    console.error('Create Order Error:', error);
    if (stockReserved && adminClient && itemsForReserve.length > 0) {
      try {
        const { error: restoreError } = await adminClient.rpc('atomic_restore_stock', {
          items: itemsForReserve,
        });
        if (restoreError) {
          console.error('Failed to restore stock after createRazorpayOrder error:', restoreError);
        }
      } catch (restoreErr) {
        console.error('Failed to restore stock after createRazorpayOrder error:', restoreErr);
      }
    }
    return { success: false, error: 'An unexpected error occurred. Please try again.' };
  }
}

const verifyPaymentSchema = z.object({
  order_id: z.string().uuid('Invalid order ID'),
  razorpay_payment_id: z.string().min(1, 'Payment ID is required').max(100),
  razorpay_order_id: z.string().min(1, 'Razorpay Order ID is required').max(100),
  razorpay_signature: z.string().min(1, 'Signature is required').max(256),
});

export async function verifyPayment(data: {
  order_id: string;
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}) {
  const supabase = await createClient();

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const ip = await getClientIp();

    const rl = await rateLimit(
      `verifyPayment:${ip}:${user?.id || 'guest'}`,
      10,
      60_000,
      { failClosed: true }
    );
    if (!rl.success) return { success: false, error: 'Too many requests.' };

    const parsed = verifyPaymentSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Please check your payment details and try again.' };
    }

    // 1. Verify HMAC signature
    const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!secret) {
      return { success: false, error: 'Online payment is temporarily unavailable. Please try again shortly or contact us on WhatsApp.' };
    }
    const body = parsed.data.razorpay_order_id + '|' + parsed.data.razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');

    const sigBuffer = Buffer.from(parsed.data.razorpay_signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (
      sigBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
    ) {
      return { success: false, error: "We couldn't confirm your payment. If money was deducted, please contact us with your order details and we'll help right away." };
    }

    const adminClient = createAdminClient();

    // 2. Verify order exists and matches razorpay_order_id
    const { data: existingOrder } = await adminClient
      .from('orders')
      .select('id, user_id, status')
      .eq('id', parsed.data.order_id)
      .eq('razorpay_order_id', parsed.data.razorpay_order_id)
      .maybeSingle();

    if (!existingOrder) {
      return { success: false, error: 'Order not found.' };
    }

    if (existingOrder.status === 'confirmed') {
      return { success: true };
    }

    if (existingOrder.status !== 'pending') {
      return { success: false, error: "This order has already been processed or can't be updated." };
    }

    // 3. Atomic pending -> confirmed update (only transition winner sends confirmation email)
    const { data: confirmedOrder, error } = await adminClient
      .from('orders')
      .update({
        status: 'confirmed',
        razorpay_payment_id: parsed.data.razorpay_payment_id,
      })
      .eq('id', parsed.data.order_id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('Update Order Status Error:', error);
      return { success: false, error: "We received your payment, but couldn't update your order right now. Please contact support with your payment details." };
    }

    if (confirmedOrder) {
      await sendOrderConfirmedEmail(confirmedOrder.id).catch((err) =>
        console.error('[EmailService] verifyPayment notification error:', err)
      );
      // WhatsApp automation temporarily disabled — re-enable later
      // await notifyOrderConfirmed(confirmedOrder.id).catch((err) =>
      //   console.error('[WhatsApp] verifyPayment notification error:', err)
      // );
    }

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error: unknown) {
    console.error('Verify Payment Exception:', error);
    return { success: false, error: "We couldn't confirm your payment just now. Please check My Orders or contact us before trying again." };
  }
}

const paymentFailureSchema = z.object({
  order_id: z.string().uuid('Invalid order ID'),
  razorpay_order_id: z.string().min(1, 'Razorpay Order ID is required').max(100),
  reason: z.string().max(300).optional(),
});

export async function recordPaymentFailure(data: {
  order_id: string;
  razorpay_order_id: string;
  reason?: string;
}) {
  try {
    const parsed = paymentFailureSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: "We couldn't update your payment status right now. Please try again." };
    }

    const ip = await getClientIp();
    const rl = await rateLimit(
      `paymentFailure:${ip}:${parsed.data.order_id}`,
      5,
      60_000,
      { failClosed: true }
    );
    if (!rl.success) {
      return { success: false, error: 'Too many requests.' };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const adminClient = createAdminClient();

    // Require BOTH matching order UUID and razorpay_order_id
    const { data: existingOrder } = await adminClient
      .from('orders')
      .select('id, user_id, status, razorpay_order_id')
      .eq('id', parsed.data.order_id)
      .eq('razorpay_order_id', parsed.data.razorpay_order_id)
      .maybeSingle();

    if (!existingOrder || existingOrder.status !== 'pending') {
      return { success: false, error: "We couldn't update your payment status right now." };
    }

    // Ownership check for logged-in customer orders
    if (existingOrder.user_id && existingOrder.user_id !== user?.id) {
      return { success: false, error: 'Unauthorized.' };
    }

    // Verify directly with Razorpay that no payment was authorized/captured
    try {
      const paymentsRes = await getRazorpayInstance().orders.fetchPayments(
        parsed.data.razorpay_order_id
      );
      const hasPaidOrAuthorized = (paymentsRes?.items || []).some(
        (p) => p.status === 'captured' || p.status === 'authorized'
      );
      if (hasPaidOrAuthorized) {
        return { success: false, error: 'Payment was already received for this order.' };
      }
    } catch (rzpErr) {
      console.error('Razorpay payment verification error before failure:', rzpErr);
      // Fail safe: do NOT prematurely restore stock if gateway state cannot be confirmed
      return { success: false, error: 'Unable to verify payment status right now.' };
    }

    // Atomic conditional transition prevents double stock restoration
    const { data: updatedOrder, error } = await adminClient
      .from('orders')
      .update({
        status: 'failed',
        failed_at: new Date().toISOString(),
      })
      .eq('id', existingOrder.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (error || !updatedOrder) {
      return { success: false, error: "We couldn't update your payment status right now." };
    }

    const { data: orderItems } = await adminClient
      .from('order_items')
      .select('product_id, quantity')
      .eq('order_id', existingOrder.id);

    if (orderItems && orderItems.length > 0) {
      await adminClient.rpc('atomic_restore_stock', {
        items: orderItems,
      });
    }

    await sendOrderStatusEmail(existingOrder.id, 'failed').catch((err) =>
      console.error('[EmailService] recordPaymentFailure notification error:', err)
    );
    // WhatsApp automation temporarily disabled — re-enable later
    // await notifyOrderStatusChange(existingOrder.id, 'failed').catch((err) =>
    //   console.error('[WhatsApp] recordPaymentFailure notification error:', err)
    // );

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error: unknown) {
    console.error('Record Payment Failure Exception:', error);
    return { success: false, error: "We couldn't update your payment status right now. Please try again." };
  }
}
