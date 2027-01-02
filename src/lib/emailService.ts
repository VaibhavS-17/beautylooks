import 'server-only';

import { Resend } from 'resend';
import { createAdminClient } from '@/lib/supabase/admin';
import { buildUnsubscribeUrls, getOptedOutEmails } from '@/lib/emailPreferences';

// ─────────────────────────────────────────────────────────────
// Resend Client (lazy init so missing key never crashes import/build)
// ─────────────────────────────────────────────────────────────
let cachedResend: Resend | null = null;

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn('[EmailService] RESEND_API_KEY is not configured; skipping email send.');
    return null;
  }
  if (!cachedResend) {
    cachedResend = new Resend(apiKey);
  }
  return cachedResend;
}

const BATCH_SIZE = 50; // Resend batch limit per call
const MAX_RETRIES = 3;
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://beautylooksmumbai.in').replace(/\/+$/, '');
const FROM_EMAIL = process.env.FROM_EMAIL || 'Beauty Looks <orders@beautylooksmumbai.in>';

function getAdminNotificationEmail(): string | null {
  const raw = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  if (!raw) return null;
  return raw;
}

function getAdminRecipientList(): string[] {
  const raw = getAdminNotificationEmail();
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

export interface EmailSendResult {
  success: boolean;
  skipped?: boolean;
  error?: string;
}

// ─────────────────────────────────────────────────────────────
// Shared Utilities
// ─────────────────────────────────────────────────────────────
function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function sanitizeSubjectText(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function sanitizeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function shortOrderId(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}

function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

async function sendSingleEmailWithRetry(payload: {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
  headers?: Record<string, string>;
}): Promise<EmailSendResult> {
  const resend = getResendClient();
  if (!resend) {
    return { success: false, skipped: true, error: 'RESEND_API_KEY not configured' };
  }

  const from = process.env.FROM_EMAIL?.trim() || FROM_EMAIL;
  let lastError = 'Unknown error';

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { error } = await resend.emails.send({
        from,
        to: payload.to,
        subject: sanitizeSubjectText(payload.subject),
        html: payload.html,
        ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
        ...(payload.headers ? { headers: payload.headers } : {}),
      });

      if (!error) {
        return { success: true };
      }

      lastError = `${error.name || 'ResendError'}: ${error.message || 'Unknown error'}`;
      console.error(`[EmailService] Send error (attempt ${attempt}):`, lastError);

      // Do not retry non-transient client/validation errors (e.g., invalid recipient or unverified domain)
      if (error.name === 'validation_error' || error.name === 'missing_required_field') {
        break;
      }

      if (attempt < MAX_RETRIES) {
        await delay(attempt * 1000);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unknown error';
      console.error(`[EmailService] Network error (attempt ${attempt}):`, lastError);
      if (attempt < MAX_RETRIES) {
        await delay(attempt * 1000);
      }
    }
  }

  return { success: false, error: lastError };
}

function renderEmailShell(params: {
  title: string;
  bannerText: string;
  bannerBg?: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  noteHtml?: string;
  footerNote?: string;
  unsubscribeUrl?: string | null;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safeBanner = escapeHtml(params.bannerText);
  const bannerBg = params.bannerBg || 'linear-gradient(135deg,#ca8a04 0%,#eab308 100%)';
  const safeCtaUrl = sanitizeHttpUrl(params.ctaUrl);
  const safeUnsubscribeUrl = sanitizeHttpUrl(params.unsubscribeUrl);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0; padding:0; background-color:#f5f3ee; font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f3ee;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background-color:#ffffff; border-radius:16px; overflow:hidden; box-shadow:0 4px 24px rgba(0,0,0,0.06);">

          <!-- Header -->
          <tr>
            <td style="background-color:#1a1a1a; padding:28px 32px; text-align:center;">
              <h1 style="margin:0; color:#ffffff; font-size:22px; font-weight:700; letter-spacing:2px; font-family:Georgia,'Times New Roman',serif;">
                BEAUTY LOOKS
              </h1>
              <p style="margin:4px 0 0; color:#ca8a04; font-size:11px; letter-spacing:3px; text-transform:uppercase;">MUMBAI</p>
            </td>
          </tr>

          <!-- Announcement Banner -->
          <tr>
            <td style="background:${bannerBg}; padding:16px 32px; text-align:center;">
              <p style="margin:0; color:#ffffff; font-size:14px; font-weight:700; letter-spacing:1.2px; text-transform:uppercase;">
                ${safeBanner}
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:32px 32px 24px; color:#1a1a1a; font-size:14px; line-height:1.6;">
              ${params.bodyHtml}
            </td>
          </tr>

          ${
            params.ctaLabel && safeCtaUrl
              ? `
          <!-- CTA Button -->
          <tr>
            <td style="padding:0 32px 28px; text-align:center;">
              <a
                href="${escapeHtml(safeCtaUrl)}"
                style="display:inline-block; padding:14px 40px; background-color:#1a1a1a; color:#ffffff; text-decoration:none; border-radius:10px; font-size:13px; font-weight:700; letter-spacing:1.5px; text-transform:uppercase;"
              >
                ${escapeHtml(params.ctaLabel)}
              </a>
            </td>
          </tr>`
              : ''
          }

          ${
            params.noteHtml
              ? `
          <!-- Note -->
          <tr>
            <td style="padding:0 32px 24px; text-align:center;">
              <p style="margin:0; font-size:12px; color:#888;">
                ${params.noteHtml}
              </p>
            </td>
          </tr>`
              : ''
          }

          <!-- Footer -->
          <tr>
            <td style="background-color:#fafaf8; padding:20px 32px; text-align:center; border-top:1px solid #eee;">
              <p style="margin:0; font-size:11px; color:#aaa; line-height:1.6;">
                ${params.footerNote || 'Thank you for shopping with Beauty Looks Mumbai.'}<br />
                ${
                  safeUnsubscribeUrl
                    ? `<a href="${escapeHtml(safeUnsubscribeUrl)}" style="color:#888; text-decoration:underline;">Unsubscribe or manage email preferences</a><br />`
                    : ''
                }
                &copy; ${new Date().getFullYear()} Beauty Looks Mumbai. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

// ─────────────────────────────────────────────────────────────
// Order Data Loading Helpers
// ─────────────────────────────────────────────────────────────
interface OrderItemForEmail {
  quantity: number;
  unit_price: number;
  products: { name?: string | null; images?: string[] | null } | Array<{ name?: string | null; images?: string[] | null }> | null;
}

interface OrderRowForEmail {
  id: string;
  user_id: string | null;
  total_amount: number;
  status: string;
  created_at: string;
  shipping_address: Record<string, unknown> | null;
  courier_name?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  order_items?: OrderItemForEmail[] | null;
}

async function fetchOrderForEmail(orderId: string): Promise<OrderRowForEmail | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('orders')
    .select(`
      id,
      user_id,
      total_amount,
      status,
      created_at,
      shipping_address,
      courier_name,
      tracking_number,
      tracking_url,
      order_items (
        quantity,
        unit_price,
        products (
          name,
          images
        )
      )
    `)
    .eq('id', orderId)
    .maybeSingle();

  if (error) {
    console.error('[EmailService] Error fetching order for email:', error.message);
    return null;
  }

  return (data as unknown as OrderRowForEmail) || null;
}

async function resolveCustomerRecipient(order: OrderRowForEmail): Promise<{
  fullName: string;
  email: string | null;
  phone: string;
}> {
  const addr = order.shipping_address || {};
  const fullName = String(addr.fullName || addr.full_name || addr.name || 'Customer').trim() || 'Customer';
  const phone = String(addr.phone || '').trim();
  let email = String(addr.email || '').trim().toLowerCase() || null;

  if (!email && order.user_id) {
    try {
      const supabase = createAdminClient();
      const { data: userData } = await supabase.auth.admin.getUserById(order.user_id);
      if (userData?.user?.email) {
        email = userData.user.email.trim().toLowerCase();
      }
    } catch (err) {
      console.warn(
        '[EmailService] Could not look up fallback user email:',
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
  }

  return { fullName, email, phone };
}

function formatShippingAddressHtml(addr: Record<string, unknown> | null): string {
  if (!addr) return '<p style="margin:0;color:#666;">Not provided</p>';
  const line1 = String(addr.addressLine1 || addr.line1 || addr.address_line1 || '').trim();
  const line2 = String(addr.addressLine2 || addr.line2 || addr.address_line2 || '').trim();
  const city = String(addr.city || '').trim();
  const state = String(addr.state || '').trim();
  const pincode = String(addr.pincode || addr.zip || '').trim();
  const phone = String(addr.phone || '').trim();
  const fullName = String(addr.fullName || addr.full_name || addr.name || '').trim();

  const lines = [
    fullName ? `<strong>${escapeHtml(fullName)}</strong>` : '',
    line1 ? escapeHtml(line1) : '',
    line2 ? escapeHtml(line2) : '',
    city || state || pincode
      ? escapeHtml(`${city}${city && state ? ', ' : ''}${state}${pincode ? ` — ${pincode}` : ''}`)
      : '',
    phone ? `Phone: ${escapeHtml(phone)}` : '',
  ].filter(Boolean);

  return `<p style="margin:0; color:#444; font-size:13px; line-height:1.6;">${lines.join('<br />')}</p>`;
}

function buildOrderItemsTableHtml(items: OrderItemForEmail[] | null | undefined): string {
  if (!items || items.length === 0) return '';

  const rows = items
    .map((item) => {
      const prod = Array.isArray(item.products) ? item.products[0] : item.products;
      const name = escapeHtml(String(prod?.name || 'Product'));
      const qty = Math.max(1, Number(item.quantity || 1));
      const lineTotal = Number(item.unit_price || 0) * qty;
      return `
        <tr>
          <td style="padding:10px 8px; border-bottom:1px solid #eee; color:#1a1a1a; font-size:13px;">
            ${name}
          </td>
          <td style="padding:10px 8px; border-bottom:1px solid #eee; color:#555; font-size:13px; text-align:center;">
            ${qty}
          </td>
          <td style="padding:10px 8px; border-bottom:1px solid #eee; color:#1a1a1a; font-size:13px; font-weight:600; text-align:right; white-space:nowrap;">
            ${formatInr(lineTotal)}
          </td>
        </tr>`;
    })
    .join('');

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; margin:16px 0 0; border:1px solid #eee; border-radius:10px; overflow:hidden;">
      <thead>
        <tr style="background-color:#fafaf8;">
          <th style="padding:10px 8px; text-align:left; font-size:11px; text-transform:uppercase; letter-spacing:0.8px; color:#888; border-bottom:1px solid #eee;">Item</th>
          <th style="padding:10px 8px; text-align:center; font-size:11px; text-transform:uppercase; letter-spacing:0.8px; color:#888; border-bottom:1px solid #eee;">Qty</th>
          <th style="padding:10px 8px; text-align:right; font-size:11px; text-transform:uppercase; letter-spacing:0.8px; color:#888; border-bottom:1px solid #eee;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>`;
}

// ─────────────────────────────────────────────────────────────
// Order Confirmed Email (+ Optional Admin New Order Alert)
// ─────────────────────────────────────────────────────────────
export async function sendOrderConfirmedEmail(orderId: string): Promise<EmailSendResult> {
  try {
    const order = await fetchOrderForEmail(orderId);
    if (!order) {
      return { success: false, skipped: true, error: 'Order not found' };
    }

    const { fullName, email } = await resolveCustomerRecipient(order);
    const shortId = shortOrderId(order.id);
    const totalLabel = formatInr(Number(order.total_amount));
    const orderUrl = order.user_id ? `${APP_URL}/account/orders/${order.id}` : `${APP_URL}/products`;
    const ctaLabel = order.user_id ? 'VIEW ORDER' : 'CONTINUE SHOPPING';
    const itemsTable = buildOrderItemsTableHtml(order.order_items);
    const addressHtml = formatShippingAddressHtml(order.shipping_address);

    let customerResult: EmailSendResult = { success: false, skipped: true, error: 'No customer email' };

    if (email) {
      const bodyHtml = `
        <p style="margin:0 0 12px;">Hi <strong>${escapeHtml(fullName)}</strong>,</p>
        <p style="margin:0 0 16px;">
          Thank you for shopping with Beauty Looks Mumbai! We've received your order <strong>#${shortId}</strong> and are getting it ready for dispatch.
        </p>
        ${itemsTable}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 20px;">
          <tr>
            <td style="font-size:14px; font-weight:700; color:#1a1a1a;">Total Paid</td>
            <td style="font-size:18px; font-weight:800; color:#ca8a04; text-align:right;">${totalLabel}</td>
          </tr>
        </table>
        <div style="background-color:#fafaf8; border:1px solid #eee; border-radius:10px; padding:14px 16px;">
          <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:#888;">Shipping Address</p>
          ${addressHtml}
        </div>
      `;

      const html = renderEmailShell({
        title: `Order #${shortId} Confirmed`,
        bannerText: `Order #${shortId} Confirmed`,
        bodyHtml,
        ctaLabel,
        ctaUrl: orderUrl,
        noteHtml: order.user_id
          ? 'We will email you tracking details as soon as your order ships.'
          : 'We will email you tracking details at this address as soon as your order ships.',
      });

      customerResult = await sendSingleEmailWithRetry({
        to: [email],
        subject: `Order Confirmed — #${shortId} | Beauty Looks Mumbai`,
        html,
      });

      if (customerResult.success) {
        console.log(`[EmailService] Sent order confirmation email for #${shortId} to ${email}`);
      }
    } else {
      console.warn(`[EmailService] Order #${shortId} has no recipient email address.`);
    }

    // Optional fail-open admin alert email
    const adminEmails = getAdminRecipientList();
    if (adminEmails.length > 0) {
      const itemCount = (order.order_items || []).reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
      );
      const adminHtml = renderEmailShell({
        title: `New Order #${shortId}`,
        bannerText: `New Order Received — ${totalLabel}`,
        bannerBg: 'linear-gradient(135deg,#047857 0%,#10b981 100%)',
        bodyHtml: `
          <p style="margin:0 0 12px;"><strong>Order ID:</strong> #${shortId}</p>
          <p style="margin:0 0 6px;"><strong>Customer:</strong> ${escapeHtml(fullName)}${email ? ` (${escapeHtml(email)})` : ''}</p>
          <p style="margin:0 0 6px;"><strong>Items:</strong> ${itemCount || 1}</p>
          <p style="margin:0 0 16px;"><strong>Total:</strong> ${totalLabel}</p>
          ${itemsTable}
        `,
        ctaLabel: 'OPEN ADMIN ORDERS',
        ctaUrl: `${APP_URL}/admin/orders`,
        footerNote: 'Beauty Looks Mumbai Admin Notification.',
      });

      await sendSingleEmailWithRetry({
        to: adminEmails,
        subject: `New Order #${shortId} (${totalLabel}) — ${sanitizeSubjectText(fullName)}`,
        html: adminHtml,
        ...(email ? { replyTo: email } : {}),
      }).catch((err) =>
        console.error('[EmailService] Admin new order alert error:', err instanceof Error ? err.message : 'Unknown error')
      );
    }

    return customerResult;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[EmailService] Unexpected error in sendOrderConfirmedEmail:', message);
    return { success: false, error: message };
  }
}

// ─────────────────────────────────────────────────────────────
// Order Status Emails (shipped / delivered / cancelled / failed)
// ─────────────────────────────────────────────────────────────
export async function sendOrderStatusEmail(
  orderId: string,
  status: 'shipped' | 'delivered' | 'cancelled' | 'failed',
  options?: {
    courierName?: string | null;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
  }
): Promise<EmailSendResult> {
  try {
    const order = await fetchOrderForEmail(orderId);
    if (!order) {
      return { success: false, skipped: true, error: 'Order not found' };
    }

    const { fullName, email } = await resolveCustomerRecipient(order);
    if (!email) {
      console.warn(`[EmailService] Skipping ${status} email for order ${order.id}: no recipient email.`);
      return { success: false, skipped: true, error: 'No customer email' };
    }

    const shortId = shortOrderId(order.id);
    const totalLabel = formatInr(Number(order.total_amount));
    const orderUrl = order.user_id ? `${APP_URL}/account/orders/${order.id}` : `${APP_URL}/products`;

    let subject = '';
    let bannerText = '';
    let bannerBg = 'linear-gradient(135deg,#ca8a04 0%,#eab308 100%)';
    let bodyHtml = '';
    let ctaLabel: string | undefined = order.user_id ? 'VIEW ORDER' : undefined;
    let ctaUrl: string | undefined = order.user_id ? orderUrl : undefined;
    let noteHtml: string | undefined;

    if (status === 'shipped') {
      const courier = (options?.courierName || order.courier_name || '').trim();
      const awb = (options?.trackingNumber || order.tracking_number || '').trim();
      const trackingUrl = sanitizeHttpUrl(options?.trackingUrl || order.tracking_url);

      subject = `Your Beauty Looks Order #${shortId} Has Shipped!`;
      bannerText = 'Your Order Is On The Way';
      bannerBg = 'linear-gradient(135deg,#1d4ed8 0%,#3b82f6 100%)';

      const trackingDetails = [
        courier ? `<p style="margin:0 0 6px;"><strong>Courier:</strong> ${escapeHtml(courier)}</p>` : '',
        awb ? `<p style="margin:0 0 6px;"><strong>Tracking / AWB:</strong> <span style="font-family:monospace;font-weight:700;">${escapeHtml(awb)}</span></p>` : '',
      ].filter(Boolean);

      bodyHtml = `
        <p style="margin:0 0 12px;">Hi <strong>${escapeHtml(fullName)}</strong>,</p>
        <p style="margin:0 0 16px;">
          Great news! Your order <strong>#${shortId}</strong> (${totalLabel}) has been shipped and is on its way to you.
        </p>
        ${
          trackingDetails.length > 0
            ? `<div style="background-color:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:14px 16px; margin-bottom:16px;">
                ${trackingDetails.join('')}
               </div>`
            : ''
        }
        <div style="background-color:#fafaf8; border:1px solid #eee; border-radius:10px; padding:14px 16px;">
          <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:#888;">Delivering To</p>
          ${formatShippingAddressHtml(order.shipping_address)}
        </div>
      `;

      if (trackingUrl) {
        ctaLabel = 'TRACK SHIPMENT';
        ctaUrl = trackingUrl;
      }
      noteHtml = 'Need help with your delivery? Reply to this email and our team will assist you.';
    } else if (status === 'delivered') {
      subject = `Your Beauty Looks Order #${shortId} Was Delivered!`;
      bannerText = 'Order Delivered';
      bannerBg = 'linear-gradient(135deg,#047857 0%,#10b981 100%)';

      bodyHtml = `
        <p style="margin:0 0 12px;">Hi <strong>${escapeHtml(fullName)}</strong>,</p>
        <p style="margin:0 0 16px;">
          Your order <strong>#${shortId}</strong> (${totalLabel}) has been delivered! We hope you love your products.
        </p>
        ${buildOrderItemsTableHtml(order.order_items)}
      `;
      noteHtml = 'If anything looks off with your order, please reply to this email within 48 hours.';
    } else if (status === 'cancelled') {
      subject = `Your Beauty Looks Order #${shortId} Has Been Cancelled`;
      bannerText = 'Order Cancelled';
      bannerBg = 'linear-gradient(135deg,#57534e 0%,#78716c 100%)';

      bodyHtml = `
        <p style="margin:0 0 12px;">Hi <strong>${escapeHtml(fullName)}</strong>,</p>
        <p style="margin:0 0 16px;">
          Your order <strong>#${shortId}</strong> (${totalLabel}) has been cancelled.
        </p>
        <p style="margin:0;">
          If payment was already deducted, a refund will be initiated back to your original payment method as per bank timelines (typically 5–7 business days).
        </p>
      `;
      ctaLabel = 'CONTINUE SHOPPING';
      ctaUrl = `${APP_URL}/products`;
      noteHtml = 'Have questions about this cancellation? Simply reply to this email.';
    } else {
      subject = `Action Needed: Payment Failed for Order #${shortId}`;
      bannerText = 'Payment Unsuccessful';
      bannerBg = 'linear-gradient(135deg,#b91c1c 0%,#ef4444 100%)';

      bodyHtml = `
        <p style="margin:0 0 12px;">Hi <strong>${escapeHtml(fullName)}</strong>,</p>
        <p style="margin:0 0 16px;">
          We couldn't complete the payment for your order <strong>#${shortId}</strong> (${totalLabel}). Your items have been released back to stock so you can retry whenever you're ready.
        </p>
        <p style="margin:0;">
          If any amount was debited from your account, it is automatically reversed by your bank or payment provider within 5–7 business days.
        </p>
      `;
      ctaLabel = 'TRY CHECKOUT AGAIN';
      ctaUrl = `${APP_URL}/checkout`;
      noteHtml = 'Need help completing your order? Reply to this email.';
    }

    const html = renderEmailShell({
      title: subject,
      bannerText,
      bannerBg,
      bodyHtml,
      ctaLabel,
      ctaUrl,
      noteHtml,
    });

    const result = await sendSingleEmailWithRetry({
      to: [email],
      subject,
      html,
    });

    if (result.success) {
      console.log(`[EmailService] Sent "${status}" email for #${shortId} to ${email}`);
    }

    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[EmailService] Unexpected error in sendOrderStatusEmail (${status}):`, message);
    return { success: false, error: message };
  }
}

// ─────────────────────────────────────────────────────────────
// Admin Alert: New Contact Form Submission
// ─────────────────────────────────────────────────────────────
export async function sendAdminContactEmail(contactMessageId: string): Promise<EmailSendResult> {
  try {
    const adminEmails = getAdminRecipientList();
    if (adminEmails.length === 0) {
      return { success: true, skipped: true };
    }

    const supabase = createAdminClient();
    const { data: msg, error } = await supabase
      .from('contact_messages')
      .select('id, name, email, phone, subject, message')
      .eq('id', contactMessageId)
      .maybeSingle();

    if (error || !msg) {
      return { success: false, skipped: true, error: error?.message || 'Contact message not found' };
    }

    const html = renderEmailShell({
      title: `New Contact Inquiry: ${msg.subject}`,
      bannerText: 'New Contact Inquiry',
      bodyHtml: `
        <p style="margin:0 0 8px;"><strong>Name:</strong> ${escapeHtml(msg.name)}</p>
        <p style="margin:0 0 8px;"><strong>Email:</strong> ${escapeHtml(msg.email)}</p>
        <p style="margin:0 0 8px;"><strong>Phone:</strong> ${escapeHtml(msg.phone || 'Not provided')}</p>
        <p style="margin:0 0 16px;"><strong>Subject:</strong> ${escapeHtml(msg.subject)}</p>
        <div style="background-color:#fafaf8; border:1px solid #eee; border-radius:10px; padding:14px 16px; white-space:pre-wrap; font-size:13px; color:#333;">
          ${escapeHtml(msg.message)}
        </div>
      `,
      ctaLabel: 'VIEW IN ADMIN',
      ctaUrl: `${APP_URL}/admin/messages`,
      footerNote: 'Beauty Looks Mumbai Contact Form Notification.',
    });

    return await sendSingleEmailWithRetry({
      to: adminEmails,
      subject: `Contact Form: ${sanitizeSubjectText(msg.subject)} — ${sanitizeSubjectText(msg.name)}`,
      html,
      replyTo: msg.email,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[EmailService] Unexpected error in sendAdminContactEmail:', message);
    return { success: false, error: message };
  }
}

// ─────────────────────────────────────────────────────────────
// Product shape coming from the admin update action
// ─────────────────────────────────────────────────────────────
interface RestockProduct {
  name: string;
  slug: string;
  price: number;
  salePrice: number | null;
  images: string[];
}

// ─────────────────────────────────────────────────────────────
// Core: Process all pending subscribers for a restocked product
// Only invoke from verified server-side admin actions.
// ─────────────────────────────────────────────────────────────
export async function processRestockNotifications(
  productId: string,
  product: RestockProduct,
) {
  try {
    const resend = getResendClient();
    if (!resend) return;

    const supabase = createAdminClient();
    const from = process.env.FROM_EMAIL?.trim() || FROM_EMAIL;

    // 1. Fetch all pending subscribers for this product
    const { data: subscribers, error: fetchError } = await supabase
      .from('restock_notifications')
      .select('id, email')
      .eq('product_id', productId)
      .eq('status', 'pending');

    if (fetchError) {
      console.error('[EmailService] Error fetching subscribers:', fetchError.message);
      return;
    }

    if (!subscribers || subscribers.length === 0) {
      console.log('[EmailService] No pending subscribers for product:', productId);
      return;
    }

    // 1.5. Respect global restock opt-outs from email_preferences
    const optedOut = await getOptedOutEmails(
      subscribers.map((s) => s.email),
      'restock'
    );

    const suppressedIds: string[] = [];
    const activeSubscribers = subscribers.filter((sub) => {
      const normalized = sub.email.trim().toLowerCase();
      if (optedOut.has(normalized)) {
        suppressedIds.push(sub.id);
        return false;
      }
      return true;
    });

    if (suppressedIds.length > 0) {
      await supabase
        .from('restock_notifications')
        .update({ status: 'unsubscribed' })
        .in('id', suppressedIds);
      console.log(`[EmailService] Skipped ${suppressedIds.length} unsubscribed restock subscriber(s)`);
    }

    if (activeSubscribers.length === 0) {
      console.log('[EmailService] All pending subscribers opted out for product:', productId);
      return;
    }

    console.log(`[EmailService] Sending ${activeSubscribers.length} restock notifications for "${product.name}"`);

    const safeSubjectName = sanitizeSubjectText(product.name);

    // 2. Process in batches to stay within Resend limits
    for (let i = 0; i < activeSubscribers.length; i += BATCH_SIZE) {
      const batch = activeSubscribers.slice(i, i + BATCH_SIZE);

      const emailPayloads = batch.map((sub) => {
        const unsub = buildUnsubscribeUrls(sub.email, 'restock');
        const headers: Record<string, string> | undefined = unsub.oneClickApiUrl
          ? {
              'List-Unsubscribe': `<${unsub.oneClickApiUrl}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            }
          : undefined;

        return {
          from,
          to: [sub.email],
          subject: `🎉 ${safeSubjectName} is Back In Stock!`,
          html: generateRestockEmailTemplate(product, unsub.pageUrl),
          ...(headers ? { headers } : {}),
        };
      });

      // 3. Send with retry logic
      let success = false;
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          const { error: sendError } = await resend.batch.send(emailPayloads);
          if (sendError) {
            console.error(`[EmailService] Batch send error (attempt ${attempt}):`, sendError.message || 'Unknown error');
            if (attempt < MAX_RETRIES) {
              await delay(attempt * 1000); // Exponential backoff
              continue;
            }
          } else {
            success = true;
            break;
          }
        } catch (err) {
          console.error(`[EmailService] Network error (attempt ${attempt}):`, err instanceof Error ? err.message : 'Unknown error');
          if (attempt < MAX_RETRIES) {
            await delay(attempt * 1000);
          }
        }
      }

      // 4. Mark as sent on success
      if (success) {
        const batchIds = batch.map((s) => s.id);
        const { error: updateError } = await supabase
          .from('restock_notifications')
          .update({ status: 'sent' })
          .in('id', batchIds);

        if (updateError) {
          console.error('[EmailService] Error marking notifications as sent:', updateError.message);
        }
      }
    }

    console.log(`[EmailService] Finished processing restock notifications for "${product.name}"`);
  } catch (err) {
    console.error('[EmailService] Unexpected error in processRestockNotifications:', err instanceof Error ? err.message : 'Unknown error');
  }
}

// ─────────────────────────────────────────────────────────────
// Promotional / Newsletter Email Helper (with Unsubscribe Header)
// ─────────────────────────────────────────────────────────────
export async function sendPromotionalEmail(params: {
  to: string;
  subject: string;
  bannerText: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  noteHtml?: string;
  footerNote?: string;
}): Promise<EmailSendResult> {
  try {
    const normalized = params.to.trim().toLowerCase();
    const optedOut = await getOptedOutEmails([normalized], 'promotional');
    if (optedOut.has(normalized)) {
      return { success: true, skipped: true, error: 'Recipient opted out of promotional emails' };
    }

    const unsub = buildUnsubscribeUrls(normalized, 'promotional');
    const headers: Record<string, string> | undefined = unsub.oneClickApiUrl
      ? {
          'List-Unsubscribe': `<${unsub.oneClickApiUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        }
      : undefined;

    const html = renderEmailShell({
      title: params.subject,
      bannerText: params.bannerText,
      bodyHtml: params.bodyHtml,
      ctaLabel: params.ctaLabel,
      ctaUrl: params.ctaUrl,
      noteHtml: params.noteHtml,
      footerNote: params.footerNote || 'You received this email because you subscribed to Beauty Looks Mumbai updates.',
      unsubscribeUrl: unsub.pageUrl,
    });

    return await sendSingleEmailWithRetry({
      to: [normalized],
      subject: params.subject,
      html,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[EmailService] Unexpected error in sendPromotionalEmail:', message);
    return { success: false, error: message };
  }
}

// ─────────────────────────────────────────────────────────────
// Restock HTML Email Template
// ─────────────────────────────────────────────────────────────
function generateRestockEmailTemplate(
  product: RestockProduct,
  unsubscribeUrl?: string | null
): string {
  const safeName = escapeHtml(product.name);
  const safeSlug = encodeURIComponent(product.slug);
  const productUrl = `${APP_URL}/products/${safeSlug}`;
  const price = product.salePrice ?? product.price;
  const originalPrice = product.salePrice ? product.price : null;
  const rawImg = product.images?.[0] || '';
  const imageUrl = sanitizeHttpUrl(rawImg) || `${APP_URL}/images/products/facial-kit-1.png`;

  return renderEmailShell({
    title: `${product.name} is Back In Stock!`,
    bannerText: "🎉 Great News — It's Back!",
    bodyHtml: `
      <div style="text-align:center;">
        <img
          src="${escapeHtml(imageUrl)}"
          alt="${safeName}"
          width="240"
          style="display:block; margin:0 auto 20px; border-radius:12px; max-width:100%; height:auto;"
        />
        <h2 style="margin:0 0 8px; color:#1a1a1a; font-size:20px; font-weight:700; font-family:Georgia,'Times New Roman',serif;">
          ${safeName}
        </h2>
        <p style="margin:0; font-size:24px; font-weight:800; color:#1a1a1a;">
          ₹${price.toLocaleString('en-IN')}
          ${originalPrice ? `<span style="font-size:14px; color:#999; text-decoration:line-through; margin-left:8px;">₹${originalPrice.toLocaleString('en-IN')}</span>` : ''}
        </p>
      </div>
    `,
    ctaLabel: 'SHOP NOW',
    ctaUrl: productUrl,
    noteHtml: '<em>Hurry — limited stock available. This item sold out quickly last time.</em>',
    footerNote: 'You received this email because you signed up for a restock notification.',
    unsubscribeUrl,
  });
}
