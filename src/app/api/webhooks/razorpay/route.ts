import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
// WhatsApp automation temporarily disabled — re-enable later
// import { notifyOrderConfirmed, notifyOrderStatusChange } from '@/lib/whatsapp/service';
import { sendOrderConfirmedEmail, sendOrderStatusEmail } from '@/lib/emailService';

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') || '';
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!secret) {
      return NextResponse.json(
        { error: 'RAZORPAY_WEBHOOK_SECRET not configured' },
        { status: 500 }
      );
    }

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const sigBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (
      sigBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
    ) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
    }

    let payload: any = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const event = payload.event;

    if (event === 'payment.failed') {
      const razorpayOrderId = payload.payload?.payment?.entity?.order_id;
      if (razorpayOrderId) {
        const supabase = createAdminClient();

        // Atomic pending -> failed guard prevents double stock restoration
        const { data: updatedOrder } = await supabase
          .from('orders')
          .update({
            status: 'failed',
            failed_at: new Date().toISOString(),
          })
          .eq('razorpay_order_id', razorpayOrderId)
          .eq('status', 'pending')
          .select('id')
          .maybeSingle();

        if (updatedOrder) {
          const { data: orderItems } = await supabase
            .from('order_items')
            .select('product_id, quantity')
            .eq('order_id', updatedOrder.id);

          if (orderItems && orderItems.length > 0) {
            await supabase.rpc('atomic_restore_stock', {
              items: orderItems,
            });
          }

          await sendOrderStatusEmail(updatedOrder.id, 'failed').catch((err) =>
            console.error('[EmailService] Razorpay webhook payment.failed error:', err)
          );
          // WhatsApp automation temporarily disabled — re-enable later
          // await notifyOrderStatusChange(updatedOrder.id, 'failed').catch((err) =>
          //   console.error('[WhatsApp] Razorpay webhook payment.failed error:', err)
          // );
        }
      }
    } else if (event === 'payment.captured' || event === 'order.paid') {
      const razorpayOrderId =
        payload.payload?.payment?.entity?.order_id || payload.payload?.order?.entity?.id;
      const razorpayPaymentId = payload.payload?.payment?.entity?.id;

      if (razorpayOrderId) {
        const supabase = createAdminClient();

        // Fetch current status and expected total to verify paid amount and log anomalies
        const { data: existingOrder } = await supabase
          .from('orders')
          .select('id, status, total_amount')
          .eq('razorpay_order_id', razorpayOrderId)
          .maybeSingle();

        if (existingOrder && existingOrder.status === 'pending') {
          const paidPaise = Number(
            payload.payload?.payment?.entity?.amount ??
              payload.payload?.order?.entity?.amount_paid ??
              -1
          );
          const expectedPaise = Math.round(Number(existingOrder.total_amount) * 100);
          if (!Number.isFinite(paidPaise) || paidPaise !== expectedPaise) {
            console.error('[Razorpay Webhook] Amount mismatch for order:', existingOrder.id);
            return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 });
          }

          const { data: confirmedOrder } = await supabase
            .from('orders')
            .update({
              status: 'confirmed',
              razorpay_payment_id: razorpayPaymentId,
            })
            .eq('id', existingOrder.id)
            .eq('status', 'pending')
            .select('id')
            .maybeSingle();

          if (confirmedOrder) {
            await sendOrderConfirmedEmail(confirmedOrder.id).catch((err) =>
              console.error('[EmailService] Razorpay webhook order.paid error:', err)
            );
            // WhatsApp automation temporarily disabled — re-enable later
            // await notifyOrderConfirmed(confirmedOrder.id).catch((err) =>
            //   console.error('[WhatsApp] Razorpay webhook order.paid error:', err)
            // );
          }
        } else if (
          existingOrder &&
          existingOrder.status !== 'confirmed' &&
          existingOrder.status !== 'shipped' &&
          existingOrder.status !== 'delivered'
        ) {
          console.error(
            `[Razorpay Webhook] Payment captured for non-pending order ${existingOrder.id} (status=${existingOrder.status}, payment=${razorpayPaymentId}). Manual reconciliation required.`
          );
        }
      }
    }

    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    console.error('Razorpay Webhook Error:', error);
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
}
