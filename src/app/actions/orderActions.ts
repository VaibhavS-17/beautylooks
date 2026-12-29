'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { rateLimit } from '@/lib/rate-limit';
import { validateDiscountCode } from './discountActions';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { notifyOrderConfirmed, notifyOrderStatusChange } from '@/lib/whatsapp/service';
import { markCartConverted } from './abandonedCartActions';

function getRazorpayInstance() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new Error('Missing Razorpay credentials: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set.');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().int().min(1)
  })).min(1, 'Order must contain at least one item'),
  shippingAddress: z.object({
    fullName: z.string().min(1, 'Full name is required'),
    phone: z.string().min(10, 'Contact number is required'),
    email: z.string().email('Valid email is required'),
    addressLine1: z.string().min(1, 'Address Line 1 is required'),
    city: z.string().min(1, 'City is required'),
    state: z.string().min(1, 'State is required'),
    pincode: z.string().min(6, 'Pincode is required'),
  }).passthrough(),
  paymentMethod: z.enum(['upi', 'standard']),
  discountCode: z.string().optional(),
  expectedTotal: z.number().min(0),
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
    const { data: { user } } = await supabase.auth.getUser();

    // 1. Rate Limiting
    const rl = await rateLimit(`createRazorpayOrder:${user?.id || 'anon'}`, 5, 60_000);
    if (!rl.success) return { success: false, error: 'Too many requests. Please try again later.' };

    // 2. Validate input schema
    const rawData = {
      items: data.items.map(i => ({ productId: i.productId, quantity: Number(i.quantity) })),
      shippingAddress: data.shippingAddress,
      paymentMethod: data.paymentMethod,
      discountCode: data.discountCode,
      expectedTotal: data.expectedTotal,
      cartSessionId: data.cartSessionId || null,
    };
    const parsed = createOrderSchema.safeParse(rawData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Invalid order data.' };
    }

    // 3. Calculate true total amount server-side and atomically reserve stock
    const productIds = parsed.data.items.map(item => item.productId);
    const { data: products } = await supabase
      .from('products')
      .select('id, name, price, sale_price, stock_quantity')
      .in('id', productIds);

    let calculatedTotal = 0;

    for (const item of parsed.data.items) {
      const product = products?.find(p => p.id === item.productId);
      if (!product) return { success: false, error: 'Product not found.' };
      
      const unitPrice = product.sale_price ?? product.price ?? 0;
      calculatedTotal += unitPrice * item.quantity;
      itemsForReserve.push({ product_id: item.productId, quantity: item.quantity });
    }

    // Atomically reserve stock
    adminClient = createAdminClient();
    const { data: reserveData, error: reserveError } = await adminClient.rpc('atomic_reserve_stock', {
      items: itemsForReserve
    });

    if (reserveError) {
      console.error('Stock Reservation RPC Error:', reserveError);
      return {
        success: false,
        error: 'Unable to reserve stock right now. Please try again later.',
      };
    }

    if (!reserveData?.success) {
      console.error('Stock Reservation Failed:', reserveData);
      
      // Build detailed out-of-stock items list from failed_items or by checking stock
      const outOfStockItems: Array<{ productId: string; name: string; available: number }> = [];
      
      if (reserveData?.failed_items && Array.isArray(reserveData.failed_items)) {
        for (const failed of reserveData.failed_items) {
          const product = products?.find(p => p.id === failed.product_id);
          outOfStockItems.push({
            productId: failed.product_id,
            name: product?.name || 'Unknown Product',
            available: failed.available ?? 0,
          });
        }
      } else {
        // Fallback: re-check stock for all items
        for (const item of parsed.data.items) {
          const product = products?.find(p => p.id === item.productId);
          if (product && product.stock_quantity < item.quantity) {
            outOfStockItems.push({
              productId: item.productId,
              name: product.name || 'Unknown Product',
              available: product.stock_quantity,
            });
          }
        }
      }

      // Build user-friendly error message
      const itemNames = outOfStockItems.map(i => i.available === 0 ? i.name : `${i.name} (only 1 left)`);
      const errorMsg = outOfStockItems.length > 0
        ? `The following items are out of stock: ${itemNames.join(', ')}. Please remove them to continue.`
        : 'Insufficient stock for one or more items. Another customer may have just purchased it.';

      return { success: false, error: errorMsg, outOfStockItems };
    }

    stockReserved = true;

    const shippingCharge = calculatedTotal >= 499 ? 0 : 49;
    const baseFinal = calculatedTotal + shippingCharge;

    // Apply Coupon Code if valid
    let couponDiscountAmount = 0;
    if (parsed.data.discountCode) {
      const discountCheck = await validateDiscountCode(parsed.data.discountCode);
      if (discountCheck.success && discountCheck.discount) {
        couponDiscountAmount = baseFinal * (discountCheck.discount.discount_percent / 100);
      }
    }

    // 4. Apply 2% discount for UPI
    let finalAmount = Math.max(0, baseFinal - couponDiscountAmount);
    let upiDiscount = 0;
    if (parsed.data.paymentMethod === 'upi') {
      upiDiscount = finalAmount * 0.02; // 2% discount
      finalAmount = Math.max(0, finalAmount - upiDiscount);
    }

    // Price Mismatch Guard
    // Allow a small tolerance for floating point rounding issues (e.g., within 1 INR)
    if (Math.abs(finalAmount - parsed.data.expectedTotal) > 1) {
      await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
      stockReserved = false;
      return { 
        success: false, 
        error: 'Price mismatch detected. Prices may have been updated. Please refresh your cart.' 
      };
    }

    // Razorpay expects amount in paise (multiply by 100)
    const amountInPaise = Math.round(finalAmount * 100);
    const isFreeOrder = amountInPaise === 0;

    if (!isFreeOrder && amountInPaise < 100) {
      await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
      stockReserved = false;
      return {
        success: false,
        error: 'Minimum payable amount for online payment is ₹1. Please adjust your cart or coupon.',
      };
    }

    // 5. Create Razorpay Order (skip for 100% discounted ₹0 orders)
    let razorpayOrderId: string | null = null;
    if (!isFreeOrder) {
      const rpOrder = await getRazorpayInstance().orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt: `receipt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      });

      if (!rpOrder || !rpOrder.id) {
        await adminClient.rpc('atomic_restore_stock', { items: itemsForReserve });
        stockReserved = false;
        return { success: false, error: 'Failed to create payment order with gateway.' };
      }
      razorpayOrderId = rpOrder.id;
    }

    // 6. Create order in DB (free ₹0 orders are immediately confirmed)
    // Use service-role adminClient (user_id is strictly from verified supabase.auth.getUser())
    // so the AFTER INSERT refresh_metrics_trigger can refresh admin_daily_metrics safely.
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
        error: 'Failed to save order to database.' 
      };
    }

    // 7. Insert order items
    if (products && products.length > 0) {
      const orderItemsToInsert = parsed.data.items.map(item => {
        const product = products.find(p => p.id === item.productId);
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
          error: 'Failed to save order items.'
        };
      }
    }

    // 8. Increment discount usage count
    if (parsed.data.discountCode && couponDiscountAmount > 0) {
      const { data: currentDiscount } = await adminClient
        .from('discount_codes')
        .select('usage_count')
        .eq('code', parsed.data.discountCode.toUpperCase())
        .single();
      if (currentDiscount) {
        await adminClient
          .from('discount_codes')
          .update({ usage_count: currentDiscount.usage_count + 1 })
          .eq('code', parsed.data.discountCode.toUpperCase());
      }
    }

    // 9. Mark any opted-in abandoned cart session as converted
    if (parsed.data.cartSessionId) {
      await markCartConverted(parsed.data.cartSessionId, order.id);
    }

    if (isFreeOrder) {
      await notifyOrderConfirmed(order.id).catch((err) =>
        console.error('[WhatsApp] Free order confirmation error:', err)
      );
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
      keyId: process.env.RAZORPAY_KEY_ID!.trim()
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
    const errorMessage = 'An unexpected error occurred. Please try again.';
    return { success: false, error: errorMessage };
  }
}

const verifyPaymentSchema = z.object({
  order_id: z.string().uuid('Invalid order ID'),
  razorpay_payment_id: z.string().min(1, 'Payment ID is required'),
  razorpay_order_id: z.string().min(1, 'Razorpay Order ID is required'),
  razorpay_signature: z.string().min(1, 'Signature is required'),
});

export async function verifyPayment(data: {
  order_id: string;
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}) {
  const supabase = await createClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();

    // Rate limit
    const rl = await rateLimit(`verifyPayment:${user?.id || 'anon'}`, 10, 60_000);
    if (!rl.success) return { success: false, error: 'Too many requests.' };

    const parsed = verifyPaymentSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Invalid data' };
    }

    // 1. Verify Signature
    const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!secret) {
      return { success: false, error: 'Payment gateway configuration error.' };
    }
    const body = parsed.data.razorpay_order_id + '|' + parsed.data.razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(body.toString())
      .digest('hex');

    const sigBuffer = Buffer.from(parsed.data.razorpay_signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
      return { success: false, error: 'Payment verification failed: Invalid signature.' };
    }

    const adminClient = createAdminClient();

    // 2. Verify order exists in DB
    const { data: existingOrder } = await adminClient
      .from('orders')
      .select('id, user_id, status')
      .eq('id', parsed.data.order_id)
      .eq('razorpay_order_id', parsed.data.razorpay_order_id)
      .single();
      
    if (!existingOrder) {
      return { success: false, error: 'Order not found.' };
    }
    
    // Check if already confirmed (e.g. by webhook)
    if (existingOrder.status === 'confirmed') {
      return { success: true };
    }
    
    // 3. Update order to confirmed
    const { error } = await adminClient
      .from('orders')
      .update({
        status: 'confirmed',
        razorpay_payment_id: parsed.data.razorpay_payment_id,
      })
      .eq('id', parsed.data.order_id);

    if (error) {
      console.error('Update Order Status Error:', error);
      return { success: false, error: 'Failed to update order status.' };
    }

    // 4. Stock is already decremented atomically during order creation.
    // No need to decrement it again here.

    // 5. Trigger idempotent WhatsApp confirmation + admin alert (fail-open)
    await notifyOrderConfirmed(parsed.data.order_id).catch((err) =>
      console.error('[WhatsApp] verifyPayment notification error:', err)
    );

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error: unknown) {
    console.error('Verify Payment Exception:', error);
    return { success: false, error: 'An unexpected error occurred during verification.' };
  }
}

export async function recordPaymentFailure(data: { order_id: string; reason?: string } | string) {
  const adminClient = createAdminClient();
  const orderId = typeof data === 'string' ? data : data.order_id;
  if (!orderId) return { success: false, error: 'Order ID is required.' };

  try {
    // Ensure order exists and is strictly pending
    const { data: existingOrder } = await adminClient
      .from('orders')
      .select('id, status')
      .eq('id', orderId)
      .single();

    if (!existingOrder || existingOrder.status !== 'pending') {
      return { success: false, error: 'Order cannot be marked as failed.' };
    }

    const { error } = await adminClient
      .from('orders')
      .update({
        status: 'failed',
        failed_at: new Date().toISOString(),
      })
      .eq('id', orderId);

    if (error) {
      console.error('Record Payment Failure Error:', error);
      return { success: false, error: 'Failed to record payment failure status.' };
    }

    // Restore reserved stock for this failed order
    const { data: orderItems } = await adminClient
      .from('order_items')
      .select('product_id, quantity')
      .eq('order_id', orderId);

    if (orderItems && orderItems.length > 0) {
      await adminClient.rpc('atomic_restore_stock', {
        items: orderItems
      });
    }

    // Trigger idempotent WhatsApp payment-failed notification (fail-open)
    await notifyOrderStatusChange(orderId, 'failed').catch((err) =>
      console.error('[WhatsApp] recordPaymentFailure notification error:', err)
    );

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error: unknown) {
    console.error('Record Payment Failure Exception:', error);
    return { success: false, error: 'An unexpected error occurred while recording failure.' };
  }
}

