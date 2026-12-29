# QA Test Cases — Beauty Looks Mumbai

Priority-tiered test suite covering core e-commerce flows, payments, webhooks, WhatsApp integration, alerts, admin operations, and security/RLS.

- For physical order fulfillment, shipping rules, tracking, invoice printing, WhatsApp delivery-status webhooks, and post-delivery returns/refunds, see **[delivery-cases.md](./delivery-cases.md)**.
- Steps are written for **manual QA / store owners** first. Optional **Dev / DB Verification** notes include Supabase SQL checks, API triggers, and webhook checks.

---

## Priority Legend

| Priority | Meaning | Run Cadence |
| --- | --- | --- |
| **P0** | Critical revenue, data integrity, payment, or security path | Every deploy / release |
| **P1** | Important feature, notification, or admin workflow | Before major releases |
| **P2** | Edge case, validation, or secondary user flow | Periodic regression |

## Status Key

Use the `Status` column during test runs: `[ ]` Pending · `[x]` Pass · `[!]` Fail · `[-]` Blocked / N/A

---

## Test Environment & Prerequisites

### Required Accounts & Roles
- **Guest user:** Incognito browser window (no active session)
- **Customer user:** Registered non-admin account (`profiles.role = 'user'` / customer role)
- **Second customer user:** For cross-user authorization / RLS isolation checks
- **Admin user:** Account with `profiles.role = 'admin'`

### Required Test Data
- At least 1 active in-stock product priced **< ₹499** (e.g., ₹299)
- At least 1 active in-stock product priced **≥ ₹499** (e.g., ₹650)
- At least 1 active product with **`sale_price`** set lower than `price`
- At least 1 active product with **`stock_quantity = 1`** (low-stock / race condition tests)
- At least 1 active product with **`stock_quantity = 0`** (out-of-stock / restock alert tests)
- At least 1 active coupon code (e.g., `SAVE10` — 10% off), 1 expired coupon, and 1 coupon at its `usage_limit`
- Razorpay configured in **Test Mode** (`RAZORPAY_KEY_ID` starting with `rzp_test_`)
- WhatsApp tested in both **Dry Run** (`dry_run_mode = true` in `/admin/whatsapp`) and **Live** mode (if Meta Cloud API credentials are configured)

### Key Routes & Tables Quick Reference
- **Storefront:** `/`, `/products`, `/products/[slug]`, `/blog`, `/faq`, `/contact`, `/shipping`, `/returns`
- **Customer:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/cart`, `/wishlist`, `/checkout`, `/account`, `/account/orders`, `/account/orders/[orderId]`, `/account/addresses`, `/account/profile`
- **Admin:** `/admin`, `/admin/orders`, `/admin/products`, `/admin/categories`, `/admin/brands`, `/admin/discounts`, `/admin/reviews`, `/admin/messages`, `/admin/whatsapp`, `/admin/settings`
- **API Endpoints:** `POST /api/webhooks/razorpay`, `GET|POST /api/webhooks/whatsapp`, `GET|POST /api/cron/abandoned-carts`

---

## Summary Matrix

| Module | Prefix | P0 | P1 | P2 | Total |
| --- | --- | :---: | :---: | :---: | :---: |
| 1. Storefront, Catalog & Static Pages | `TC-STR` | 1 | 3 | 2 | 6 |
| 2. Auth, Sessions & Protected Routes | `TC-AUTH` | 3 | 3 | 1 | 7 |
| 3. Cart, Wishlist & Persistence Sync | `TC-CART` | 2 | 3 | 2 | 7 |
| 4. Pricing, Coupons, Shipping & UPI Discount | `TC-PRC` | 3 | 2 | 1 | 6 |
| 5. Checkout & Razorpay Payment Flow | `TC-CHK` | 5 | 3 | 1 | 9 |
| 6. Razorpay Webhooks & Reconciliation | `TC-WHK` | 3 | 1 | 1 | 5 |
| 7. Back-in-Stock Alerts | `TC-RST` | 1 | 3 | 1 | 5 |
| 8. Abandoned Cart Recovery & Cron | `TC-ABC` | 1 | 3 | 1 | 5 |
| 9. WhatsApp Console, Settings & Click-to-Chat | `TC-WA` | 1 | 4 | 1 | 6 |
| 10. Account, Reviews & Contact Form | `TC-ACC` | 1 | 4 | 1 | 6 |
| 11. Admin Console & Bulk Operations | `TC-ADM` | 2 | 3 | 1 | 6 |
| 12. Security, RLS & Rate Limiting | `TC-SEC` | 4 | 3 | 0 | 7 |
| **Total** | | **27** | **35** | **13** | **75** |

---

## 1. Storefront, Catalog & Static Pages

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-STR-01` | P0 | Home & catalog load active products | Active products exist in DB | 1. Open `/` and `/products`.<br>2. Verify hero, featured sections, and product cards render with images and INR prices. | Pages load with HTTP 200 and no console/runtime errors. Only `is_active = true` products appear. Sale products show `sale_price`. | Verify in Supabase: inactive products (`is_active = false`) do not appear in rendered HTML/cards. | [ ] |
| `TC-STR-02` | P1 | Filter & search catalog | Multiple categories, brands, skin types | 1. On `/products`, filter by category, brand, and skin type.<br>2. Search by partial product name.<br>3. Clear filters. | Matching products update accurately. Clearing filters restores the full active catalog. | N/A | [ ] |
| `TC-STR-03` | P1 | Product Detail Page (PDP) states | 1 in-stock product, 1 out-of-stock (`stock_quantity = 0`) product | 1. Open PDP of in-stock product.<br>2. Open PDP of out-of-stock product. | In-stock PDP enables **Add to Cart**. Out-of-stock PDP disables purchase and shows back-in-stock notify form. | Check `products.stock_quantity` matches displayed availability. | [ ] |
| `TC-STR-04` | P1 | Policy & info pages render cleanly | None | Visit `/about`, `/faq`, `/shipping`, `/returns`, `/privacy`, `/terms`, `/blog`. | All pages render without 404/errors and reflect accurate store policy (₹499 free shipping, 7-day returns). | Confirm `src/app/sitemap.ts` and `robots.ts` respond properly. | [ ] |
| `TC-STR-05` | P2 | Blog detail & invalid slug handling | At least 1 published blog post | 1. Open a published post `/blog/[slug]`.<br>2. Open `/blog/non-existent-slug`.<br>3. Open `/products/non-existent-slug`. | Published post displays full content. Non-existent slugs show a clean 404 state without crashing. | Verify unpublished posts (`is_published = false`) are not publicly listed. | [ ] |
| `TC-STR-06` | P2 | Product FAQ display on PDP | Product has JSON `faqs` configured in admin | Open the product's PDP and expand FAQ items. | Each configured Q&A displays and toggles cleanly. | Check `products.faqs` JSON array matches rendered entries. | [ ] |

---

## 2. Auth, Sessions & Protected Routes

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-AUTH-01` | P0 | New customer registration & login | Email not yet registered | 1. Go to `/register` and submit valid details.<br>2. Complete verification if enabled.<br>3. Sign in at `/login`. | User session is established and user lands in `/account`. | Confirm row exists in `auth.users` and `profiles` with non-admin role. | [ ] |
| `TC-AUTH-02` | P0 | Default-deny redirects for unauthenticated users | Logged out | 1. Visit `/account`, `/account/orders`, `/account/profile`, `/account/addresses`, `/admin`, `/admin/orders`. | Each redirects to `/login?redirect=<pathname>`. | Verify behavior matches `src/proxy.ts` `PUBLIC_ROUTES`. | [ ] |
| `TC-AUTH-03` | P0 | Non-admin blocked from `/admin` | Logged in as regular customer | 1. Navigate to `/admin`, `/admin/orders`, `/admin/whatsapp`. | Proxy redirects user to `/` and denies admin access. | Confirm `profiles.role !== 'admin'` prevents server action execution too (see `TC-SEC-01`). | [ ] |
| `TC-AUTH-04` | P1 | Logged-in user redirected from `/login` and `/register` | Logged in as customer | Open `/login` and `/register`. | Automatically redirected to `/account`. | Check `AUTH_ONLY_ROUTES` in `src/proxy.ts`. | [ ] |
| `TC-AUTH-05` | P1 | Invalid login credentials | Existing account | Submit wrong password on `/login`. | Clear error message displayed; no session cookie issued. | Check auth response has no stack trace or account enumeration leakage. | [ ] |
| `TC-AUTH-06` | P1 | Password reset flow | Existing email account | 1. Submit email on `/forgot-password`.<br>2. Follow reset link to `/auth/callback` → `/reset-password`.<br>3. Set new password and log in with it. | Old password stops working; new password succeeds. | Check `NEXT_PUBLIC_APP_URL` matches reset link host. | [ ] |
| `TC-AUTH-07` | P2 | Logout clears session | Logged in | Click Sign Out in account/header, then visit `/account`. | Session cleared and `/account` redirects to `/login`. | Verify Supabase auth cookies are removed in DevTools. | [ ] |

---

## 3. Cart, Wishlist & Persistence Sync

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-CART-01` | P0 | Add, update quantity, remove cart items | In-stock product | 1. Add product to cart.<br>2. Increment/decrement quantity on `/cart`.<br>3. Remove item. | Header badge, line totals, and subtotal update immediately without page reload. | N/A | [ ] |
| `TC-CART-02` | P0 | Authenticated cart syncs to Supabase | Logged in as customer | 1. Add 2 products to cart.<br>2. Refresh page or log in from a second browser/incognito window. | Cart contents persist across reload and new session. | Query `cart_items` / persistent cart table for `user.id`. | [ ] |
| `TC-CART-03` | P1 | Guest cart persists across reload | Logged out | 1. Add item to cart.<br>2. Refresh page. | Item remains in cart via Zustand persisted client state. | Check browser `localStorage` entry. | [ ] |
| `TC-CART-04` | P1 | Quantity cannot exceed available stock | Product with `stock_quantity = 2` | Attempt to set quantity to `3` in PDP/cart. | Quantity capped or clear insufficient-stock feedback shown before checkout. | Also verify server rejection in `TC-CHK-05`. | [ ] |
| `TC-CART-05` | P1 | Wishlist add, remove & sync | Logged in as customer | 1. Toggle wishlist on PDP/card.<br>2. Open `/wishlist`.<br>3. Reload page.<br>4. Move item to cart and remove from wishlist. | Wishlist state persists in Supabase and updates immediately on toggle. | Verify wishlist rows match `user.id`. | [ ] |
| `TC-CART-06` | P2 | Guest cart checkout allowed | Logged out | 1. Add item as guest.<br>2. Navigate to `/checkout`. | `/checkout` loads publicly (no forced login redirect). | Confirmed by `PUBLIC_ROUTES` in `src/proxy.ts`. | [ ] |
| `TC-CART-07` | P2 | Empty cart checkout guard | Empty cart | Navigate directly to `/checkout`. | User sees empty-cart message / link back to `/products` and cannot submit an empty order. | Verify `createOrderSchema` also enforces `items.min(1)`. | [ ] |

---

## 4. Pricing, Coupons, Shipping & UPI Discount

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-PRC-01` | P0 | Free shipping threshold (≥ ₹499) vs flat ₹49 | Cart items < ₹499 and ≥ ₹499 | 1. Cart subtotal ₹498 → check shipping.<br>2. Cart subtotal ₹499 → check shipping.<br>3. Cart subtotal ₹1,200 → check shipping. | Subtotal `< ₹499`: shipping = **₹49**.<br>Subtotal `≥ ₹499`: shipping = **₹0** (Free). | Matches `calculatedTotal >= 499 ? 0 : 49` in `orderActions.ts`. | [ ] |
| `TC-PRC-02` | P0 | Valid coupon + 2% UPI discount stacking | Active coupon `SAVE10` (10% off), cart subtotal ₹600 | 1. Apply `SAVE10` (case-insensitive, e.g., `save10`).<br>2. Select **UPI** payment method.<br>3. Switch to **Standard** payment method. | Base = `₹600 + ₹0 = ₹600`.<br>After 10% coupon = `₹540`.<br>With UPI (2% off `₹540`) = **`₹529.20`**.<br>With Standard = **`₹540.00`**. | Confirm Razorpay order `amount` in paise equals `Math.round(finalAmount * 100)`. | [ ] |
| `TC-PRC-03` | P0 | Server-side price validation rejects tampered totals | Cart subtotal ₹600 | Attempt to submit `createRazorpayOrder` with manipulated `expectedTotal` (e.g., `100`, delta > ₹1). | Server returns error: `"Price mismatch detected. Prices may have been updated. Please refresh your cart."` No Razorpay order is created. | Inspect server action response; confirm no row inserted into `orders`. | [ ] |
| `TC-PRC-04` | P1 | Expired coupon rejected | Coupon with `valid_until` in the past | Enter expired coupon at `/checkout` and click Apply. | Error: `"This discount code has expired"`; discount not applied. | Check `discount_codes.valid_until < now()`. | [ ] |
| `TC-PRC-05` | P1 | Usage-limit-reached coupon rejected | Coupon with `usage_count >= usage_limit` | Enter maxed-out coupon at `/checkout` and click Apply. | Error: `"This discount code has reached its usage limit"`; discount not applied. | Confirm `discount_codes.usage_count` does not increment further. | [ ] |
| `TC-PRC-06` | P2 | Invalid code & remove coupon | Any cart | 1. Enter `NOPE999` → Apply.<br>2. Apply valid code → click Remove. | Invalid code shows `"Invalid or expired discount code"`. Removing resets total back to pre-coupon amount. | N/A | [ ] |

---

## 5. Checkout & Razorpay Payment Flow

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-CHK-01` | P0 | Logged-in checkout success (UPI) | Logged in, in-stock item (qty 5), Razorpay Test Mode | 1. Fill shipping address & phone.<br>2. Select UPI.<br>3. Complete Razorpay test payment. | Order transitions `pending` → `confirmed`; stock decrements by ordered qty; `razorpay_payment_id` saved; cart cleared; confirmation UI shown. | SQL: `SELECT status, total_amount, razorpay_order_id, razorpay_payment_id FROM orders WHERE id = '<id>';` and check `products.stock_quantity`. | [ ] |
| `TC-CHK-02` | P0 | Guest checkout success (Standard card) | Logged out, in-stock item | 1. Go to `/checkout` as guest.<br>2. Enter full name, 10-digit phone, email, address, 6-digit pincode.<br>3. Select Standard and complete Razorpay test payment. | Order created with `user_id = NULL`, `status = 'confirmed'`, and `order_items` populated. | SQL: verify `orders.user_id IS NULL` and `shipping_address` JSON contains full customer details. | [ ] |
| `TC-CHK-03` | P0 | Coupon `usage_count` increments on order creation | Active coupon `SAVE10` with `usage_count = 0` | Apply `SAVE10` and create order via checkout. | `discount_codes.usage_count` increments from `0` to `1`. | SQL: `SELECT code, usage_count FROM discount_codes WHERE code = 'SAVE10';` | [ ] |
| `TC-CHK-04` | P0 | Payment failed / modal dismissed restores stock | Product with `stock_quantity = 3` | 1. Start checkout (qty 1) → order created (`pending`, stock becomes `2`).<br>2. Fail payment in Razorpay test modal. | `recordPaymentFailure` sets `status = 'failed'`, populates `failed_at`, and restores `stock_quantity` back to `3`. | SQL: verify `orders.status = 'failed'`, `failed_at IS NOT NULL`, `products.stock_quantity = 3`. | [ ] |
| `TC-CHK-05` | P0 | Atomic stock reservation prevents overselling | Product with `stock_quantity = 1` | 1. Open two sessions (A and B) with same item (qty 1) in cart.<br>2. Submit checkout nearly simultaneously in both. | Exactly one order succeeds and reserves stock (qty → `0`). The other fails with out-of-stock message listing item name. | SQL: verify `products.stock_quantity = 0` (never negative) and only 1 active `orders` row exists. | [ ] |
| `TC-CHK-06` | P1 | Checkout address validation | Logged in or guest | Submit checkout with: missing name, phone < 10 digits, invalid email, missing address line 1/city/state, pincode < 6 digits. | Validation error returned matching exact missing/invalid field; no stock reserved and no Razorpay modal opens. | Matches `createOrderSchema` in `orderActions.ts`. | [ ] |
| `TC-CHK-07` | P1 | Invalid payment signature rejected | Valid pending order in DB | Call `verifyPayment` with tampered `razorpay_signature`. | Returns `"Payment verification failed: Invalid signature."`; order stays `pending`. | Uses `crypto.timingSafeEqual` against HMAC-SHA256(`order_id|payment_id`). | [ ] |
| `TC-CHK-08` | P1 | Guest account upgrade after checkout | Guest just completed checkout | On confirmation screen, use the upgrade guest to account option with email + password. | New auth account created via `upgradeGuestToAccount` and user can view the order in `/account/orders`. | Check `profiles` and `orders.user_id` association. | [ ] |
| `TC-CHK-09` | P2 | `verifyPayment` idempotent on already-confirmed order | Order already `confirmed` (e.g., via webhook) | Trigger `verifyPayment` again with valid signature. | Returns `{ success: true }` without error, duplicate stock deduction, or duplicate WhatsApp confirmation. | Verify `whatsapp_logs` has only 1 automatic `order_confirmed` entry. | [ ] |

---

## 6. Razorpay Webhooks & Reconciliation

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-WHK-01` | P0 | `payment.captured` / `order.paid` confirms pending order | Order in DB with `status = 'pending'` and known `razorpay_order_id` | Send signed `POST /api/webhooks/razorpay` with valid `x-razorpay-signature` for `payment.captured` or `order.paid`. | Returns HTTP `200 { "status": "ok" }`. Order updates to `confirmed` with `razorpay_payment_id`. Automatic WhatsApp confirmation triggers. | SQL: verify `orders.status = 'confirmed'`, `whatsapp_logs` entry exists (or `dry_run`). | [ ] |
| `TC-WHK-02` | P0 | `payment.failed` fails pending order & restores stock | Order in DB with `status = 'pending'`, reserved qty = 1 | Send signed `POST /api/webhooks/razorpay` with `event: "payment.failed"`. | Returns HTTP `200`. Order updates to `failed` with `failed_at`, reserved stock restored via `atomic_restore_stock`, and payment-failed WhatsApp notification triggers. | SQL: check `orders.status = 'failed'` and `products.stock_quantity` restored. | [ ] |
| `TC-WHK-03` | P0 | Invalid webhook signature rejected | Valid webhook payload | Send `POST /api/webhooks/razorpay` with wrong or missing `x-razorpay-signature`. | Returns HTTP `400 { "error": "Invalid webhook signature" }`. Order status unchanged. | Verify with `curl` using `RAZORPAY_WEBHOOK_SECRET` (or fallback `RAZORPAY_KEY_SECRET`). | [ ] |
| `TC-WHK-04` | P1 | Malformed JSON body rejected | Valid HMAC signature over invalid JSON string | Send `POST /api/webhooks/razorpay` with signed invalid JSON body. | Returns HTTP `400 { "error": "Invalid JSON payload" }`. | Confirm no unhandled 500 error in server logs. | [ ] |
| `TC-WHK-05` | P2 | Duplicate webhook delivery is safe | Order already `confirmed` | Replay identical `payment.captured` webhook. | Returns HTTP `200 { "status": "ok" }`. No duplicate stock change or duplicate WhatsApp confirmation. | Check `whatsapp_logs` idempotency key count = 1. | [ ] |

---

## 7. Back-in-Stock Alerts

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-RST-01` | P0 | Restock transition `0 → >0` sends alerts | Product with `stock_quantity = 0`; 1 email-only subscriber and 1 email + opted-in WhatsApp subscriber | 1. In `/admin/products`, edit product stock from `0` to `5`.<br>2. Save. | Batched Resend email sent to both subscribers; WhatsApp `restock_alert` sent (or `dry_run`) only to the opted-in subscriber. | Check `restock_notifications` status and `whatsapp_logs` (`event_type = 'restock_alert'`). | [ ] |
| `TC-RST-02` | P1 | Subscribe email-only on OOS PDP | Product with `stock_quantity = 0` | Enter valid email (leave WhatsApp opt-in unchecked) and submit. | Subscription succeeds. | SQL: `whatsapp_opt_in = false`, `whatsapp_status = 'not_requested'`, `status = 'pending'`. | [ ] |
| `TC-RST-03` | P1 | Subscribe with WhatsApp opt-in & validation | Product with `stock_quantity = 0` | 1. Check WhatsApp opt-in with invalid phone (`12345`) → submit.<br>2. Enter valid 10-digit Indian mobile (`9876543210`) → submit. | Invalid phone rejected with `"Please enter a valid WhatsApp phone number."` Valid phone stored normalized as `919876543210`. | SQL: verify `phone = '919876543210'`, `whatsapp_opt_in = true`, `whatsapp_status = 'pending'`. | [ ] |
| `TC-RST-04` | P1 | Updating stock from `5 → 10` does NOT trigger alerts | Product with `stock_quantity = 5`, pending subscriber exists | Edit stock in admin from `5` to `10`. | No restock email or WhatsApp message sent. | Confirm no new `restock_alert` rows in `whatsapp_logs`. | [ ] |
| `TC-RST-05` | P2 | Duplicate subscription upgrades opt-in gracefully | Email already has `pending` subscription without WhatsApp | Re-submit same email with WhatsApp opt-in + valid phone. | Returns success without creating duplicate row; existing row updates with `whatsapp_opt_in = true` and normalized phone. | SQL: verify single row in `restock_notifications` for `(product_id, email)`. | [ ] |

---

## 8. Abandoned Cart Recovery & Cron

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-ABC-01` | P0 | Cron requires valid `CRON_SECRET` Bearer token | `CRON_SECRET` set in env | 1. Call `GET /api/cron/abandoned-carts` without header.<br>2. Call with wrong Bearer token.<br>3. Call with correct `Authorization: Bearer <CRON_SECRET>`. | Requests 1 & 2 return HTTP `401 Unauthorized`. Request 3 returns HTTP `200` with `{ status, processed, sent, dryRun, failed }`. | Also verify `POST` method works identically. | [ ] |
| `TC-ABC-02` | P1 | Opt-in unchecked does NOT create lead | Guest on `/checkout` with item in cart | Enter phone & email; leave WhatsApp reminder checkbox **unchecked** (default). | No row created in `abandoned_cart_leads`. | Default state in `checkout/page.tsx` is `false`. | [ ] |
| `TC-ABC-03` | P1 | Opt-in lead captured & processed after delay | `notify_abandoned_cart = true`, delay = `60` min | 1. On `/checkout`, enter valid phone + check WhatsApp opt-in.<br>2. Backdate `abandoned_cart_leads.created_at` by 65 min in DB (or wait).<br>3. Trigger cron endpoint. | Cron sends 1 `abandoned_cart_reminder` (or `dry_run`). Re-running cron does NOT resend to same lead. | SQL: check `abandoned_cart_leads.whatsapp_status` and `whatsapp_logs`. | [ ] |
| `TC-ABC-04` | P1 | Completing checkout marks lead as recovered | Opted-in abandoned cart session exists (`cartSessionId`) | Complete checkout from that same browser session. | `cart_sessions.status = 'converted'`; `abandoned_cart_leads.status = 'recovered'` with `recovered_order_id` populated; cron skips it. | SQL: verify `recovered_order_id = <order_id>`. | [ ] |
| `TC-ABC-05` | P2 | Manual reminder from `/admin/whatsapp` | Pending lead in `/admin/whatsapp` | Click manual send reminder action for a pending lead. | Message processed (live or `dry_run`) and status updates in dashboard logs. | Verify `whatsapp_logs.triggered_by = 'admin'`. | [ ] |

---

## 9. WhatsApp Console, Settings & Click-to-Chat

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-WA-01` | P0 | Admin WhatsApp settings save & persist | Logged in as admin | 1. Open `/admin/whatsapp`.<br>2. Update support number, dry-run toggle, delay minutes (min 15, max 1440), admin alert numbers, and event toggles.<br>3. Save and reload page. | All settings persist across reload. Invalid phone numbers or delay `< 15` show validation errors. | SQL: check `whatsapp_settings` (`id = 'default'`) and `site_settings.whatsapp_support_number`. | [ ] |
| `TC-WA-02` | P1 | Dry-run mode logs without calling Meta API | `dry_run_mode = true` | Trigger an order confirmation or test message from `/admin/whatsapp`. | Log entry written with `status = 'dry_run'`. No outbound message sent to WhatsApp user. | SQL: `SELECT event_type, status, recipient_phone FROM whatsapp_logs ORDER BY created_at DESC LIMIT 5;` | [ ] |
| `TC-WA-03` | P1 | Live test message sender (`/admin/whatsapp`) | Valid Meta env vars, `dry_run_mode = false` | Use test sender with `hello_world` mode to a verified test number. | Returns success; log entry recorded with `meta_message_id` (`wamid.*`). Message arrives on test phone. | Check `getEnvStatus()` indicators in `/admin/whatsapp`. | [ ] |
| `TC-WA-04` | P1 | Floating click-to-chat & PDP inquiry links | `whatsapp_support_number` set | 1. Click floating WhatsApp button.<br>2. Click PDP WhatsApp inquiry button.<br>3. Click Track Support on `/account/orders/[orderId]`. | Opens `https://wa.me/<normalized_number>?text=...` with prefilled context (including order ID on order page). | Confirm `buildWaMeUrl` strips `+`, spaces, and leading `0`. | [ ] |
| `TC-WA-05` | P1 | Template override respected | Override set for `order_confirmed` | Set custom template name override in `/admin/whatsapp`, save, trigger event. | Outbound payload / dry-run log uses custom template name instead of default `bl_order_confirmed`. | Check `resolveTemplateName` in `src/lib/whatsapp/templates.ts`. | [ ] |
| `TC-WA-06` | P2 | Contact form triggers admin WhatsApp alert | `notify_admin_new_contact = true`, admin alert number configured | Submit `/contact` form with valid details. | Message saved in `contact_messages` and `admin_new_contact` notification logged/sent to admin alert numbers. | SQL: check `contact_messages` and `whatsapp_logs`. | [ ] |

---

## 10. Account, Reviews & Contact Form

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-ACC-01` | P0 | Customer can only view own orders | User A and User B each have orders | While logged in as User A, navigate to `/account/orders/<User-B-orderId>`. | Returns 404 (`notFound()`); User B's order details never leak. | Matches `.eq('user_id', user.id)` + RLS policy. | [ ] |
| `TC-ACC-02` | P1 | Saved address CRUD & default toggle | Logged in as customer | On `/account/addresses`, add address, edit it, set as default, delete non-default address. | Changes persist after reload; default address pre-fills at `/checkout`. | Verify `addresses` table rows for `user.id`. | [ ] |
| `TC-ACC-03` | P1 | Profile & security management | Logged in as customer | On `/account/profile`, update name/phone and verify password-change UI works cleanly. | Updated profile details persist and appear in account greeting/order fallback. | Check `profiles` table update. | [ ] |
| `TC-ACC-04` | P1 | Review restricted to delivered orders only | Customer has (a) no order, (b) `confirmed` order, (c) `delivered` order | Check review eligibility and attempt submit for each product on its PDP. | Only product (c) allows submitting a review. Submitting a second review for the same product returns `"You have already reviewed this product."` | Matches `checkReviewEligibility` & `createReview` in `reviewActions.ts`. | [ ] |
| `TC-ACC-05` | P1 | Contact form submission & validation | None | 1. Submit invalid email/empty message on `/contact`.<br>2. Submit valid message. | Invalid input shows validation error. Valid message saves and appears in `/admin/messages` as `unread`. | SQL: verify `contact_messages.status = 'unread'`. | [ ] |
| `TC-ACC-06` | P2 | Buy It Again / Reorder button | Customer has past order | Click Reorder / Buy It Again on `/account/orders` or order detail page. | Items are added back to cart and user is navigated smoothly toward cart/checkout. | Verify cart quantities reflect past order items. | [ ] |

---

## 11. Admin Console & Bulk Operations

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-ADM-01` | P0 | Admin product CRUD + duplicate slug guard | Logged in as admin | 1. Create product in `/admin/products`.<br>2. Try creating another product with same name (duplicate slug).<br>3. Edit product and toggle `is_active`. | First succeeds and appears on `/products`. Duplicate returns `"A product with slug ... already exists."` Deactivated product disappears from storefront. | Check `products` table unique constraint `23505`. | [ ] |
| `TC-ADM-02` | P0 | Admin orders filtering & CSV export | Multiple orders across statuses | 1. On `/admin/orders`, filter by status and search.<br>2. Click Export CSV. | Table filters accurately. CSV file (`beautylooks_orders*.csv`) downloads with matching columns and values. | Open CSV in Excel/Sheets to verify encoding and columns. | [ ] |
| `TC-ADM-03` | P1 | Admin category & brand CRUD | Logged in as admin | Create, update, and delete a test category and brand. | Storefront filters reflect changes immediately after revalidation. | Check `revalidatePath` updates `/products` and `/`. | [ ] |
| `TC-ADM-04` | P1 | Admin discount code management | Logged in as admin | On `/admin/discounts`, create code with `discount_percent`, `usage_limit`, `valid_until`, then toggle inactive. | Active code works at checkout; deactivated code is immediately rejected. | Verify `discount_codes.is_active` toggle. | [ ] |
| `TC-ADM-05` | P1 | Admin contact message status workflow | Unread message exists | On `/admin/messages`, change status `unread` → `read` → `replied`. | Status updates persist across reload. | Check `contact_messages.status`. | [ ] |
| `TC-ADM-06` | P2 | Admin dashboard charts & metrics | Orders exist | Open `/admin`. | Dashboard KPI cards and Recharts charts render cleanly without hydration errors or NaN values. | Cross-check order count/revenue against `orders` table. | [ ] |

---

## 12. Security, RLS & Rate Limiting

| ID | Priority | Title | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `TC-SEC-01` | P0 | Admin Server Actions enforce role check | Regular customer session | Invoke admin Server Actions (`createProduct`, `updateOrderStatusAdmin`, `updateWhatsAppSettings`, `resendOrderWhatsApp`, `updateMessageStatus`) directly. | Every action returns `"Unauthorized"` / `"Unauthorized. Admin access required."` with zero DB mutation. | Verify `verifyAdmin` executes before every mutation. | [ ] |
| `TC-SEC-02` | P0 | Supabase RLS blocks cross-user reads/writes | User A & User B tokens | Attempt via Supabase client (anon key + User A JWT) to read/update User B's `orders`, `addresses`, `profiles`, or read `whatsapp_settings` / `whatsapp_logs`. | Zero unauthorized rows returned; writes rejected by RLS. | Confirm RLS is enabled on all sensitive tables (migrations `016`, `019`, `020`). | [ ] |
| `TC-SEC-03` | P0 | Rate limiting on `createRazorpayOrder` | Same user/anon session | Trigger `createRazorpayOrder` > **5 times within 60 seconds**. | 6th request returns `"Too many requests. Please try again later."` | Confirm atomic RPC in migration `018_atomic_rate_limit.sql`. | [ ] |
| `TC-SEC-04` | P0 | Rate limiting on `contact`, `restock`, and `verifyPayment` | Same email / user | Exceed limits within 60s:<br>- `submitContactForm`: > 3/min per email<br>- `subscribeRestockNotification`: > 5/min per email<br>- `verifyPayment`: > 10/min per user | Requests beyond limit return rate-limit error and do not insert rows / send alerts. | Verify rate-limit key prefix matches `contact:`, `restock:`, `verifyPayment:`. | [ ] |
| `TC-SEC-05` | P1 | Unauthenticated `updateMessageStatus` rejected | Logged out | Call `updateMessageStatus` directly without session. | Returns `{ success: false, error: 'Unauthorized' }`. | N/A | [ ] |
| `TC-SEC-06` | P1 | Timing-safe signature comparisons | Webhook endpoints | Send truncated, padded, or different-length signatures to `/api/webhooks/razorpay` and `/api/webhooks/whatsapp`. | Rejected cleanly with `400`/`401` (never throws `RangeError` from `timingSafeEqual`). | Confirm buffer length checks precede `crypto.timingSafeEqual`. | [ ] |
| `TC-SEC-07` | P1 | Secrets never leaked to client bundle | Production build (`npm run build`) | Inspect `.next/static` and browser network/page source. | `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, and `CRON_SECRET` never appear in client bundles. | Only `NEXT_PUBLIC_*` and Razorpay public `keyId` (passed server→client at checkout) are exposed. | [ ] |
