# WhatsApp Integration — Spec & Implementation Summary

> **Status:** Implemented (dry-run safe). Automated outbound sends are currently **temporarily disabled** in favor of Resend order lifecycle emails; click-to-chat support remains active.  
> **Provider:** Meta WhatsApp Cloud API (direct integration)  
> **Language:** English (`en` / `en_US`) templates with configurable template names  
> **Default Support Number Fallback:** `918879655807` (placeholder `919876543210` replaced across checkout, order details, and about page)

---

## 1. Agreed Decisions Summary

| Area | Decision |
| --- | --- |
| **Scope** | Automated order notifications, click-to-chat UX upgrades, abandoned cart recovery, back-in-stock WhatsApp alerts, and admin alerts (no two-way chat/bot). |
| **Provider** | Meta WhatsApp Cloud API directly (`graph.facebook.com`). |
| **Phone Numbers** | Both the **click-to-chat support number** and the **Cloud API sender number** are configurable via env vars and Admin settings (default click-to-chat fallback: `918879655807`). |
| **Order Events** | Order Confirmed, Order Shipped (with optional courier name & tracking link/AWB), Order Delivered, Order Cancelled / Payment Failed (with retry-checkout link). |
| **Opt-in & Consent** | Transactional order updates auto-opt-in via shipping phone (with checkout notice). Marketing messages (abandoned cart & restock alerts) require an **explicit opt-in checkbox**. |
| **Abandoned Carts** | Capture opted-in checkout leads into `cart_sessions` / `abandoned_cart_leads`; send **1 reminder after 1 hour** via `CRON_SECRET`-protected `/api/cron/abandoned-carts` (plus manual send in Admin). |
| **Restock Alerts** | Keep email required and add optional WhatsApp phone + opt-in checkbox on both `NotifyMeButton` and `NotifyMeModal`; send **both** email and WhatsApp when opted in. |
| **Admin Alerts** | New confirmed order and new contact form submission, sent to configurable recipient number(s). |
| **Click-to-Chat UX** | Floating storefront button (hidden on `/admin`, positioned above `MobileBottomNav`), "Ask on WhatsApp" button on PDPs, and centralized tracking/support links on checkout success, order details, and about pages. |
| **Reliability & Tracking** | `whatsapp_logs` table with unique idempotency keys, Meta webhook (`/api/webhooks/whatsapp`) for `sent` / `delivered` / `read` / `failed`, dry-run fallback when credentials are unset, and manual "Resend WhatsApp" on orders. |
| **Admin UI** | Dedicated `/admin/whatsapp` page (tabs: **Settings & Toggles**, **Message Logs**, **Abandoned Carts**, **Test Send**), plus shipping/tracking modal and manual resend in `/admin/orders`. |

---

## 2. Architecture & Data Flow

```mermaid
flowchart LR
  subgraph Client["Storefront & Admin UI"]
    Float["Floating WA Button"]
    PDP["PDP Ask on WA"]
    Checkout["Checkout & Opt-In"]
    Notify["NotifyMe Button/Modal"]
    AdminUI["/admin/whatsapp & /admin/orders"]
  end

  subgraph Server["Next.js Server (App Router)"]
    OrderAct["orderActions.ts"]
    AdminAct["adminActions.ts"]
    ContactAct["contactActions.ts"]
    NotifyAct["notificationActions.ts"]
    CartAct["abandonedCartActions.ts"]
    RzpHook["/api/webhooks/razorpay"]
    WaHook["/api/webhooks/whatsapp"]
    Cron["/api/cron/abandoned-carts"]
    WaSvc["src/lib/whatsapp/service.ts"]
  end

  subgraph Data["Supabase PostgreSQL"]
    PublicSet["site_settings (public support #)"]
    WaSet["whatsapp_settings (admin-only)"]
    WaLogs["whatsapp_logs (idempotency + audit)"]
    Orders["orders / restock_notifications / abandoned_cart_leads"]
  end

  Meta["Meta WhatsApp Cloud API"]

  Checkout --> OrderAct
  Checkout --> CartAct
  Notify --> NotifyAct
  AdminUI --> AdminAct
  OrderAct --> WaSvc
  AdminAct --> WaSvc
  ContactAct --> WaSvc
  RzpHook --> WaSvc
  Cron --> WaSvc
  WaSvc --> WaSet
  WaSvc --> WaLogs
  WaSvc -->|"Dry-run if unset"| WaLogs
  WaSvc -->|"POST /messages"| Meta
  Meta -->|"Status webhook (HMAC)"| WaHook
  WaHook --> WaLogs
  Float -.->|"wa.me link"| PublicSet
  PDP -.->|"wa.me link"| PublicSet
  CartAct --> Orders
  OrderAct --> Orders
```

### Key Architectural Guardrails
1. **Public vs. private settings split:** Only the public `whatsapp_support_number` lives on `site_settings`. Admin alert numbers, toggles, sender reference, and template overrides live in the admin-only `whatsapp_settings` table.
2. **Fail-open & non-blocking:** WhatsApp delivery failures or missing env vars never block checkout, payment verification, Razorpay webhooks, contact submissions, or order status updates.
3. **Strict idempotency:** Both `verifyPayment` and `/api/webhooks/razorpay` can confirm or fail an order. Reserving a `whatsapp_logs` row with a unique `idempotency_key` before sending guarantees at-most-once automatic delivery per event.
4. **Dry-run fallback:** When `WHATSAPP_ACCESS_TOKEN` or `WHATSAPP_PHONE_NUMBER_ID` is unset (or `dry_run_mode` is enabled in `/admin/whatsapp`), payloads are recorded with status `dry_run` without calling Meta.
5. **Hardened RLS:** All privileged writes go through `createAdminClient()`, and new RLS policies use `(select auth.uid())` to avoid Supabase performance warnings.

---

## 3. Database Changes (`supabase/migrations/020_whatsapp_integration.sql`)

| Table | Change Summary | Access / RLS |
| --- | --- | --- |
| `site_settings` | Adds public `whatsapp_support_number` (default `918879655807`). | Existing public read / admin write policies. |
| `whatsapp_settings` | New singleton config table (`is_enabled`, `dry_run_mode`, `api_sender_number`, `admin_alert_numbers`, `abandoned_cart_delay_minutes`, 9 per-event toggles, `template_overrides`). | Admin-only read/write. |
| `orders` | Adds `courier_name`, `tracking_number`, `tracking_url`, `shipped_at`, `delivered_at`. | Existing order policies. |
| `restock_notifications` | Adds `phone`, `whatsapp_opt_in`, and `whatsapp_status` (`not_requested`, `pending`, `sent`, `failed`, `skipped`) plus partial index for pending opted-in subscribers. | Server service-role writes. |
| `abandoned_cart_leads` | Adds `customer_name`, `whatsapp_opt_in`, `whatsapp_status`, `reminder_sent_at`, `recovered_order_id`, `updated_at`; expands `status` constraint to include `whatsapp_sent`; adds partial index for overdue reminders. | Existing admin-only policy; server service-role writes. |
| `whatsapp_logs` | New audit and idempotency table with unique `idempotency_key`, `event_type`, `template_name`, `recipient_phone`, `payload`, `meta_message_id`, `status` (`dry_run`, `skipped`, `queued`, `sent`, `delivered`, `read`, `failed`), error fields, entity references, `triggered_by`, and status timestamps. | Admin-only read; server service-role writes. |

---

## 4. Environment Variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `WHATSAPP_SUPPORT_NUMBER` | Optional | `918879655807` | Fallback click-to-chat number if `site_settings.whatsapp_support_number` is empty |
| `WHATSAPP_API_VERSION` | Optional | `v21.0` | Meta Graph API version |
| `WHATSAPP_PHONE_NUMBER_ID` | For live send | — | Meta Cloud API Phone Number ID |
| `WHATSAPP_ACCESS_TOKEN` | For live send | — | Meta permanent System User access token (`whatsapp_business_messaging`) |
| `WHATSAPP_APP_SECRET` | For webhook | — | Meta App Secret for `x-hub-signature-256` HMAC-SHA256 verification |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | For webhook | — | Secret token matched during Meta webhook GET verification |
| `WHATSAPP_ADMIN_ALERT_NUMBERS` | Optional | — | Comma-separated fallback admin alert numbers |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Optional | `en` | Default Meta template language code (`en` or `en_US`) |
| `CRON_SECRET` | For cron | — | Bearer token protecting `/api/cron/abandoned-carts` |

---

## 5. Meta Message Template Registry (`en`)

Submit these templates in **Meta Business Manager → WhatsApp Manager → Message Templates**. Default names can be overridden via `/admin/whatsapp`.

| Event Key | Default Template Name | Category | Body Variables | Sample Body |
| --- | --- | --- | --- | --- |
| `order_confirmed` | `bl_order_confirmed` | UTILITY | `{{1}}` Name, `{{2}}` Short order ID, `{{3}}` Amount, `{{4}}` Order URL | Hi {{1}}, thank you for shopping with Beauty Looks Mumbai! Your order #{{2}} of {{3}} is confirmed. Track it here: {{4}} |
| `order_shipped` | `bl_order_shipped` | UTILITY | `{{1}}` Name, `{{2}}` Order ID, `{{3}}` Courier, `{{4}}` Tracking / URL | Hi {{1}}, great news! Your Beauty Looks order #{{2}} has been shipped via {{3}}. Tracking: {{4}} |
| `order_delivered` | `bl_order_delivered` | UTILITY | `{{1}}` Name, `{{2}}` Order ID, `{{3}}` Order URL | Hi {{1}}, your Beauty Looks order #{{2}} has been delivered! We hope you love your products. View order: {{3}} |
| `order_cancelled` | `bl_order_cancelled` | UTILITY | `{{1}}` Name, `{{2}}` Order ID, `{{3}}` Support URL | Hi {{1}}, your Beauty Looks order #{{2}} has been cancelled. If you paid online, any eligible refund will reflect within 5–7 business days. Need help? {{3}} |
| `payment_failed` | `bl_payment_failed` | UTILITY | `{{1}}` Name, `{{2}}` Order ID, `{{3}}` Retry URL | Hi {{1}}, payment for your Beauty Looks order #{{2}} could not be completed. No worries — you can retry here: {{3}} |
| `restock_alert` | `bl_restock_alert` | MARKETING | `{{1}}` Product name, `{{2}}` Price, `{{3}}` Product URL | Good news! {{1}} is back in stock at Beauty Looks Mumbai for {{2}}. Shop now before it sells out: {{3}} |
| `abandoned_cart_reminder` | `bl_abandoned_cart` | MARKETING | `{{1}}` Name, `{{2}}` Item summary, `{{3}}` Checkout URL | Hi {{1}}, you left {{2}} in your Beauty Looks Mumbai cart! Complete your order now: {{3}} |
| `admin_new_order` | `bl_admin_new_order` | UTILITY | `{{1}}` Order ID, `{{2}}` Customer, `{{3}}` Amount, `{{4}}` Item count, `{{5}}` Admin URL | New confirmed order #{{1}} from {{2}} — {{3}} ({{4}} items). Open: {{5}} |
| `admin_new_contact` | `bl_admin_new_contact` | UTILITY | `{{1}}` Sender, `{{2}}` Subject, `{{3}}` Phone, `{{4}}` Admin URL | New contact message from {{1}} ({{3}}): "{{2}}". View: {{4}} |

---

## 6. Implemented File Map

| Layer | Files | Responsibility |
| --- | --- | --- |
| **Database** | `supabase/migrations/020_whatsapp_integration.sql` | Schema additions, indexes, and RLS policies |
| **Core Library** | `src/lib/whatsapp/phone.ts`, `config.ts`, `templates.ts`, `service.ts` | Indian phone normalization, `wa.me` builder, config readers, template registry, Meta Graph API client with retry, idempotency, and dry-run logging |
| **API Routes** | `src/app/api/webhooks/whatsapp/route.ts`, `src/app/api/cron/abandoned-carts/route.ts` | Meta challenge verification + HMAC status updates; `CRON_SECRET`-guarded abandoned cart reminder runner |
| **Server Actions** | `src/app/actions/abandonedCartActions.ts`, `src/app/actions/whatsappActions.ts` | Checkout lead capture/conversion; admin settings, logs, manual resend, manual reminder, and test send |
| **Existing Hooks** | `orderActions.ts`, `razorpay/route.ts`, `adminActions.ts`, `contactActions.ts`, `notificationActions.ts` | Order confirmed/failed/shipped/delivered/cancelled, restock alert, and contact alert triggers |
| **Storefront UI** | `WhatsAppSupportProvider.tsx`, `FloatingWhatsAppButton.tsx`, `RootLayoutClient.tsx`, `layout.tsx`, `ScrollToTop.tsx`, `ProductPurchasePanel.tsx`, `NotifyMeButton.tsx`, `NotifyMeModal.tsx`, `checkout/page.tsx`, `account/orders/[orderId]/page.tsx`, `about/ClientPage.tsx` | Centralized support number, floating button, PDP inquiry button, tracking display, explicit marketing opt-in, and placeholder number cleanup |
| **Admin UI** | `src/app/admin/whatsapp/page.tsx`, `WhatsAppClient.tsx`, `AdminSidebar.tsx`, `admin/layout.tsx`, `admin/orders/page.tsx`, `OrdersClient.tsx`, `OrdersTab.tsx` | Dedicated 4-tab WhatsApp console, failed-send sidebar badge, shipped tracking modal, delivery badge, and manual resend controls |

---

## 7. Verification & Go-Live Checklist

### Dry-Run Verification (Before Meta Credentials)
1. Apply migration `020_whatsapp_integration.sql` in Supabase.
2. Confirm checkout, payment verification, Razorpay webhook, order failure, shipping/delivery/cancellation, contact form, and restock alerts all record `dry_run` entries in `whatsapp_logs` without duplicates or UI errors.
3. Confirm entering a phone number + checking marketing opt-in at checkout creates an `abandoned_cart_leads` row, and calling `/api/cron/abandoned-carts` with Bearer `CRON_SECRET` processes overdue leads once.
4. Confirm unauthorized requests to `/api/webhooks/whatsapp` (invalid HMAC) and `/api/cron/abandoned-carts` (missing/bad Bearer token) return `401`.
5. Confirm anonymous clients cannot read `whatsapp_settings` or `whatsapp_logs`.

### Meta Business Manager Go-Live
1. Create/verify your **Meta Business Portfolio** and **WhatsApp Business Account (WABA)**.
2. Add your dedicated Cloud API phone number (or configure WhatsApp Business App Coexistence if reusing `8879655807`).
3. Create a **System User** with `whatsapp_business_messaging` permission and generate a permanent `WHATSAPP_ACCESS_TOKEN`.
4. Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and `CRON_SECRET` in production env vars.
5. Register `https://<your-domain>/api/webhooks/whatsapp` in Meta App Dashboard → WhatsApp → Configuration, and subscribe to the **`messages`** field.
6. Submit the 9 templates from **Section 5** in WhatsApp Manager and wait for **Approved** status.
7. Schedule a cron job hitting `GET https://<your-domain>/api/cron/abandoned-carts` every 15–30 minutes with `Authorization: Bearer <CRON_SECRET>`.
8. In `/admin/whatsapp`, set admin alert number(s), turn off `dry_run_mode`, run a live **Test Send**, and verify delivery status transitions `sent → delivered → read`.
