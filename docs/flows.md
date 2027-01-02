# Core Application Flows

High-level diagrams showing how the five main workflows operate in the current codebase.

---

## 1. Checkout & Razorpay Payment Flow

Prices are always recalculated on the server, stock is reserved **before** opening the Razorpay modal, and both the client callback and webhook can confirm the order (idempotently).

```mermaid
sequenceDiagram
  actor User
  participant Checkout as "/checkout (Client)"
  participant Actions as "orderActions.ts"
  participant DB as "Supabase DB (RPC + Orders)"
  participant RZP as "Razorpay"
  participant Hook as "POST /api/webhooks/razorpay"

  User->>Checkout: Submit shipping address & payment method
  Checkout->>Actions: createRazorpayOrder(items, address, method, coupon, expectedTotal)
  Actions->>DB: Validate products & atomic_reserve_stock(items)
  Note over Actions,DB: Adds shipping (free >= ₹499, else ₹49),<br/>applies coupon + 2% UPI discount, checks price mismatch
  Actions->>RZP: orders.create(amountInPaise, INR)
  Actions->>DB: Insert order (status: pending) + order_items
  Actions-->>Checkout: orderId, razorpayOrderId, amount, keyId

  Checkout->>RZP: Open Razorpay checkout modal
  alt Payment succeeds
    RZP-->>Checkout: payment_id, order_id, signature
    Checkout->>Actions: verifyPayment(...)
    Actions->>Actions: Verify HMAC-SHA256 signature
    Actions->>DB: Update order status -> confirmed
    Checkout->>Checkout: Clear cart
  else Modal dismissed or payment fails
    Checkout->>Actions: recordPaymentFailure(orderId)
    Actions->>DB: Mark status -> failed & atomic_restore_stock(items)
  end

  RZP->>Hook: Async webhook (payment.captured / order.paid / payment.failed)
  Hook->>Hook: Verify x-razorpay-signature (HMAC-SHA256)
  Hook->>DB: Confirm pending order OR mark failed + restore stock
```

**Key files:** `src/app/checkout/page.tsx`, `src/app/actions/orderActions.ts`, `src/app/api/webhooks/razorpay/route.ts`

---

## 2. Authentication & Route Protection Flow

Every request passes through `src/proxy.ts`. It uses a default-deny `PUBLIC_ROUTES` allowlist and always checks sessions with `supabase.auth.getUser()` rather than trusting cookies alone.

```mermaid
flowchart TD
  Req["Incoming Request"] --> Pub{"In PUBLIC_ROUTES?"}
  Pub -- Yes --> AuthPage{"/login or /register?"}
  AuthPage -- No --> Allow["Allow request"]
  AuthPage -- Yes --> CheckUser1["Check supabase.auth.getUser()"]
  CheckUser1 -- Logged in --> RedirAccount["Redirect -> /account"]
  CheckUser1 -- Guest --> Allow

  Pub -- No --> CheckUser2["Check supabase.auth.getUser()"]
  CheckUser2 -- Guest --> RedirLogin["Redirect -> /login?redirect=..."]
  CheckUser2 -- Logged in --> AdminCheck{"Starts with /admin?"}
  AdminCheck -- No --> Allow
  AdminCheck -- Yes --> RoleCheck{"profiles.role === 'admin'?"}
  RoleCheck -- Yes --> Allow
  RoleCheck -- No --> RedirHome["Redirect -> /"]
```

- **Email auth:** Handled by `signInWithEmail`, `signUp`, `signOut`, `requestPasswordReset`, and `updatePassword` in `src/app/actions/auth.ts` (Zod-validated + rate-limited).
- **OAuth / reset callback:** `GET /auth/callback` exchanges the `code` query param for a session via `exchangeCodeForSession()` and redirects safely to a relative path (`next`, defaulting to `/account`).
- **Defense in depth:** `src/app/admin/layout.tsx` repeats the user and `profiles.role === 'admin'` check on the server before rendering the console.

**Key files:** `src/proxy.ts`, `src/app/actions/auth.ts`, `src/app/auth/callback/route.ts`, `src/app/admin/layout.tsx`

---

## 3. Cart, Wishlist & Persistent Sync Flow

Cart and wishlist work immediately for guests (client-side Zustand state) and automatically sync to Supabase when the user is signed in.

```mermaid
flowchart LR
  UI["Storefront UI (Navbar / MobileBottomNav / Product Cards)"]
  Store["Zustand Stores (useCartStore / useWishlistStore)"]
  Actions["cartActions.ts & wishlistActions.ts"]
  DB[("Supabase: carts & wishlist_items")]

  UI -->|"Add / update / remove"| Store
  Store -->|"If authenticated: fire-and-forget update"| Actions
  UI -->|"On auth load / change: syncWithDB()"| Store
  Store -->|"Merge local + DB items"| Actions
  Actions --> DB
  DB -->|"Merged list returned"| Store
```

- **Cart merge rule (`syncCartWithDB`):** Keeps local items as the source of truth for duplicate product IDs, appends any DB items missing locally, and upserts the merged array into `public.carts`.
- **Wishlist merge rule (`syncWishlistWithDB`):** Inserts any local product IDs not yet in `wishlist_items` and returns the union of local + DB IDs.
- **Stock check:** `checkCartStock(productIds)` queries current `stock_quantity` from `products` so the UI can warn about out-of-stock items before checkout.

**Key files:** `src/lib/store.ts`, `src/app/actions/cartActions.ts`, `src/app/actions/wishlistActions.ts`, `src/components/layout/Navbar.tsx`, `src/components/layout/MobileBottomNav.tsx`

---

## 4. Admin Management Flow

Admins manage the entire store from `/admin/*`, where server actions handle CRUD, validation, cache revalidation, and side effects.

```mermaid
flowchart LR
  Admin["Admin User (/admin/*)"]
  Layout["Admin Layout (Role Check + Badge Counts)"]
  UI["Section Clients & Tabs (orders, products, etc.)"]
  Actions["adminActions.ts & adminDiscountActions.ts"]
  DB[("Supabase Tables & Storage")]
  Reval["revalidatePath() (Refresh Storefront Cache)"]

  Admin --> Layout --> UI
  UI --> Actions
  Actions --> DB
  Actions --> Reval
```

- **Managed resources:** Orders, products, categories, brands, discount codes, blog posts, FAQs, customer reviews, contact messages, and site settings (hero images, store config).
- **Order lifecycle statuses:** `pending`, `payment_verifying`, `confirmed`, `shipped`, `delivered`, `cancelled`, `failed`.
- **Sidebar badges:** `src/app/admin/layout.tsx` loads counts for each section (unread count for `contact_messages`) on render.
- **CSV export:** Utility available at `src/app/admin/utils/exportToCsv.ts`.

**Key files:** `src/app/admin/layout.tsx`, `src/app/actions/adminActions.ts`, `src/app/actions/adminDiscountActions.ts`

---

## 5. Email Notifications & Back-in-Stock Alerts (Resend)

Customers can subscribe to out-of-stock products. When an admin restocks an item from `0` to `> 0`, the app sends batched HTML emails through Resend.

```mermaid
sequenceDiagram
  actor Customer
  participant Notify as "notificationActions.ts"
  participant DB as "restock_notifications"
  actor Admin
  participant AdminAct as "adminActions.ts (updateProduct)"
  participant Email as "emailService.ts"
  participant Resend as "Resend API"

  Customer->>Notify: subscribeRestockNotification(productId, email)
  Notify->>DB: Validate, rate-limit, insert (status: pending)
  Note over Notify,DB: Idempotent — duplicate pending subscriptions return success

  Admin->>AdminAct: Update product stock (0 -> > 0)
  AdminAct->>Email: processRestockNotifications(productId, product)
  Email->>DB: Fetch subscribers (status = pending)
  loop Batches of 50 (up to 3 retries with backoff)
    Email->>Resend: resend.batch.send(emailPayloads)
    Resend-->>Email: Success
    Email->>DB: Update batch status -> sent
  end
```

**Key files:** `src/app/actions/notificationActions.ts`, `src/app/actions/adminActions.ts`, `src/lib/emailService.ts`

---

## 6. WhatsApp Notifications, Recovery & Delivery Tracking Flow

> **Status:** Automated outbound WhatsApp sends are currently **paused** in favor of Resend order lifecycle emails; click-to-chat support remains active. Keep this reference for when WhatsApp automation is re-enabled.

Automated WhatsApp updates run through the Meta Cloud API with strict idempotency, dry-run fallback when credentials are unset, and delivery status updates via Meta's webhook.

```mermaid
flowchart LR
  Triggers["Order / Admin / Restock / Contact / Cron Triggers"]
  WaSvc["WhatsApp Service (src/lib/whatsapp/service.ts)"]
  Logs[("whatsapp_logs (idempotency_key)")]
  Meta["Meta WhatsApp Cloud API"]
  Hook["POST /api/webhooks/whatsapp"]
  AdminUI["/admin/whatsapp & /admin/orders"]

  Triggers --> WaSvc
  WaSvc -->|"Reserve unique key"| Logs
  WaSvc -->|"Dry-run if unset"| Logs
  WaSvc -->|"Send template"| Meta
  Meta -->|"sent / delivered / read / failed"| Hook
  Hook -->|"Monotonic update"| Logs
  AdminUI -->|"Logs, settings, test & manual resend"| WaSvc
```

- **Transactional order updates:** Order confirmed, shipped (with optional courier & tracking link), delivered, cancelled, and payment failed are sent using the shipping phone number.
- **Explicit marketing opt-in:** Abandoned cart reminders (1 hour after opted-in checkout capture via `/api/cron/abandoned-carts`) and WhatsApp back-in-stock alerts require an unchecked opt-in checkbox.
- **Admin alerts:** New confirmed orders and new contact form submissions notify the private recipient numbers configured in `whatsapp_settings`.
- **Click-to-chat:** Floating storefront button, product detail inquiry button, checkout success, order details, and about page all share the single configurable `whatsapp_support_number`.

**Key files:** `src/lib/whatsapp/service.ts`, `src/lib/whatsapp/templates.ts`, `src/lib/whatsapp/config.ts`, `src/lib/whatsapp/phone.ts`, `src/app/api/webhooks/whatsapp/route.ts`, `src/app/api/cron/abandoned-carts/route.ts`, `src/app/admin/whatsapp/WhatsAppClient.tsx`

---

## 7. Fulfilment, Shiprocket PDFs & Local Mumbai GST Invoicing Flow

Orders matching `shipping_settings.self_fulfil_pincodes` route to **Local Mumbai Self-Delivery** (`provider = 'self'`); all other orders route through **Shiprocket** (`provider = 'shiprocket'`).

```mermaid
flowchart LR
  Admin["/admin/orders (single or bulk)"] --> Mode{"Pincode in Local Allowlist?"}
  Mode -->|"Yes (Local Mumbai)"| Self["provider = 'self'"]
  Self --> S1["GST Tax Invoice (A4, BL/YY-YY/0001)"]
  Self --> S2["4-up A4 Delivery Labels"]
  Self --> S3["A4 Rider Dispatch Sheet"]
  Mode -->|"No (Shiprocket)"| SR["Create Shipment (with HSN & GST %)"]
  SR --> AWB["Compare Couriers & Assign AWB"]
  AWB --> Pick["Schedule Pickup"]
  Pick --> Docs["Generate / Open Label, Invoice & Manifest PDFs"]
  Docs --> Track["Webhook + API Tracking Sync -> public.orders + Resend Email"]
```

- **Sequential GST numbering:** `assign_invoice_number(p_order_id)` assigns `BL/YY-YY/0001` atomically on first print or customer invoice view (idempotent — re-prints reuse the same number).
- **GST calculation:** Prices are GST-inclusive; `src/lib/invoice/gst.ts` back-calculates taxable value (after proportional order discounts), splits **CGST + SGST** for Maharashtra (`27`) or **IGST** inter-state, applies SAC `996812` to shipping fees, and uses Trade Name `BEAUTY LOOKS` only (no legal name or bank/IFSC details).

**Key files:** `src/lib/shipping/*`, `src/lib/invoice/*`, `src/app/actions/shippingActions.ts`, `src/components/admin/OrderShiprocketPanel.tsx`, `src/components/admin/LocalPrintDocuments.tsx`, `src/components/shared/InvoicePrintView.tsx`
