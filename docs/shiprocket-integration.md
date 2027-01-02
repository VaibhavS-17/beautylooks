# BEAUTY LOOKS – SHIPROCKET API INTEGRATION

**Project:** Beauty Looks E-commerce Website  
**Integration:** Shiprocket Shipping & Logistics API  
**Frontend:** React.js  
**Backend:** Node.js / Express.js  
**Database:** Supabase (PostgreSQL)  
**Deployment:** Local Development + Vercel  
**API Provider:** Shiprocket  
**Document Version:** 2.0 *(Implemented in Next.js 16 App Router — see [Implementation Status](#implementation-status-implemented--dry-run-safe) & [Documents & Local GST Printing](#extension-documents-label-invoice-manifest--local-mumbai-gst-printing-implemented) below.)*

> **Note:** Sections 1–14 preserve the original Shiprocket specification (written with generic Express path examples). The live codebase uses Next.js 16 Server Actions & Route Handlers (`src/lib/shipping/*`, `src/app/api/shipping/*`, `src/lib/invoice/*`).

---

## 1. PROJECT OBJECTIVE

Integrate Shiprocket APIs into the existing Beauty Looks e-commerce website to automate order fulfilment, courier assignment, shipment creation, pickup scheduling and delivery tracking.

When a customer places an order on Beauty Looks, the system should be able to transfer the order details to Shiprocket and initiate the shipping process without manually entering the order into the Shiprocket dashboard.

### Expected outcome

1. Customer places an order on Beauty Looks.
2. Order is stored in Supabase.
3. Backend sends order details to Shiprocket.
4. Shiprocket creates a shipment.
5. Courier is assigned and AWB number is generated.
6. Pickup is scheduled.
7. Tracking information is received.
8. Supabase is updated with shipment status.
9. Customer can track the order through the Beauty Looks website.

## 2. CURRENT PROJECT CONFIGURATION

| Component | Technology |
|---|---|
| Frontend | React.js |
| Backend | Node.js / Express.js |
| Database | Supabase |
| Shipping provider | Shiprocket |
| Hosting | Vercel |
| Development environment | Localhost |
| API format | REST / JSON |
| Authentication | Bearer Token |

### Shiprocket account configuration

- Shiprocket account: Created
- eKYC: Completed
- API user: Created
- API credentials: Available
- Allowed IPs for PII Access: Left blank
- Integration status: Pending

**Important:** Leaving Allowed IPs for PII Access blank does not establish that all IP addresses are permitted. Confirm the account's PII access behaviour with Shiprocket and test buyer-detail retrieval from both environments.

The API user's Buyer Details Access permission must also be checked.

## 3. API CONFIGURATION

**Base URL**

`https://apiv2.shiprocket.in/v1/external`

**Authentication endpoint**

`POST /auth/login`

Full URL:

`https://apiv2.shiprocket.in/v1/external/auth/login`

Request body:

```json
{
  "email": "SHIPROCKET_API_EMAIL",
  "password": "SHIPROCKET_API_PASSWORD"
}
```

Successful authentication returns a token.

All subsequent API requests must include:

```http
Authorization: Bearer YOUR_AUTH_TOKEN
Content-Type: application/json
```

**Token management:**

- Token validity: 10 days (240 hours).
- Store the token securely on the backend.
- Reuse a valid token instead of logging in for every API call.
- Regenerate when expired.
- Handle authentication failures and retry safely.

## 4. REQUIRED API INTEGRATIONS

### A. Authentication

Method: POST

Endpoint:

`/auth/login`

Purpose:
- Authenticate the API user.
- Generate an access token.
- Authorize subsequent Shiprocket API requests.

### B. Check Courier Serviceability

Method: GET

Endpoint:

`/courier/serviceability/`

Purpose:
- Check whether the customer's delivery pincode is serviceable.
- Retrieve available courier partners.
- Retrieve shipping charges.
- Retrieve estimated delivery information.

Required parameters include:

- pickup_postcode
- delivery_postcode
- cod (0 for prepaid, 1 for COD)
- weight

Additional package dimensions and declared value should be supplied where applicable.

This API should be integrated into the checkout flow if live delivery estimates are required.

### C. Create Order / Shipment

Method: POST

Endpoint:

`/orders/create/adhoc`

Purpose:
Create a shipment in Shiprocket using the order details stored in Supabase.

Required information should include:

**Customer details**
- Customer first name
- Customer last name
- Email
- Phone number
- Billing address
- Shipping address
- City
- State
- Pincode
- Country

**Order details**
- Beauty Looks order ID
- Order date
- Product name
- Product SKU
- Quantity
- Selling price
- Payment method
- COD amount, where applicable

**Package details**
- Pickup location
- Weight (kg)
- Length (cm)
- Breadth (cm)
- Height (cm)

The API response should be used to capture:
- Shiprocket order ID
- Shiprocket shipment ID

Save these IDs in Supabase.

### D. Assign Courier / Generate AWB

Method: POST

Endpoint:

`/courier/assign/awb`

Purpose:
- Assign an available courier.
- Generate AWB (Air Waybill) number.
- Store courier details.

Required parameter:

```json
{
  "shipment_id": 123456
}
```

Use the actual shipment ID returned by the order creation API.

Save:
- AWB number
- Courier name
- Courier ID, if returned
- Shipment status

### E. Schedule Pickup

Method: POST

Endpoint:

`/courier/generate/pickup`

Purpose:
Request courier pickup from the configured Beauty Looks pickup address.

Required parameter:

```json
{
  "shipment_id": [123456]
}
```

Only schedule pickup after successful AWB generation.

### F. Generate Shipping Label

Method: POST

Endpoint:

`/courier/generate/label`

Purpose:
- Generate shipping label.
- Retrieve label document URL.
- Make label accessible to the admin team for printing.

### G. Track Shipment

Method: GET

Endpoint:

`/courier/track/awb/{awb_code}`

Purpose:
- Retrieve current shipment status.
- Retrieve tracking information.
- Display delivery progress on the customer order page.

### H. Shipping Webhook

Create a backend endpoint:

`POST /api/webhooks/shipping`

Purpose:
Receive shipment status updates from Shiprocket.

Configure the public webhook URL in the Shiprocket dashboard under Settings → API → Webhooks.

The webhook should:
1. Receive the tracking event.
2. Validate the configured security token/header according to Shiprocket's webhook specification.
3. Identify the relevant shipment using AWB or shipment identifiers.
4. Update shipment status in Supabase.
5. Record the tracking event.
6. Return HTTP 200 after successful processing.

Do not rely solely on webhook delivery. Retain the tracking API as a fallback for reconciliation.

## 5. SUPABASE DATABASE REQUIREMENTS

Create a separate `shipments` table linked to the existing `orders` table.

Suggested structure:

| Column | Data type |
|---|---|
| id | UUID |
| order_id | UUID / existing order reference |
| shiprocket_order_id | BIGINT |
| shiprocket_shipment_id | BIGINT |
| awb_code | TEXT |
| courier_name | TEXT |
| courier_id | INTEGER |
| tracking_url | TEXT |
| shipment_status | TEXT |
| pickup_status | TEXT |
| label_url | TEXT |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |
| delivered_at | TIMESTAMPTZ |

Add appropriate unique constraints for Shiprocket shipment IDs and AWB codes where present.

Also create a `shipment_events` table to store shipment status history.

Suggested columns:
- id
- shipment_id
- status
- status_description
- event_timestamp
- raw_event (JSONB)
- created_at

Use the existing orders table as the source of truth for the customer's order and payment information.

## 6. BACKEND API REQUIREMENTS

Create a separate shipping service/module in Node.js.

Suggested project structure:

```text
backend/
│
├── controllers/
│   └── shippingController.js
│
├── services/
│   └── shiprocketService.js
│
├── routes/
│   └── shippingRoutes.js
│
├── middleware/
│   └── webhookAuth.js
│
├── utils/
│   └── shiprocketToken.js
│
└── config/
    └── supabase.js
```

Suggested internal backend endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/shipping/serviceability | Check pincode |
| POST | /api/shipping/rates | Calculate shipping |
| POST | /api/shipping/create | Create shipment |
| POST | /api/shipping/assign-awb | Assign courier |
| POST | /api/shipping/pickup | Schedule pickup |
| GET | /api/shipping/track/:orderId | Track order |
| POST | /api/webhooks/shipping | Receive status updates |

These are Beauty Looks backend endpoints, not Shiprocket endpoints.

## 7. ORDER PROCESSING WORKFLOW

Implement the following workflow:

**Step 1: Customer places order**
- Customer adds products to cart.
- Customer enters shipping details.
- Customer selects prepaid or COD.
- Backend validates the order.

**Step 2: Save order**
- Create order in Supabase.
- Save customer, item, amount and payment details.
- Generate a unique Beauty Looks order ID.

**Step 3: Verify payment**
- For prepaid orders, verify payment through the payment gateway's server-side confirmation/webhook.
- For COD orders, validate the COD amount.
- Do not create a shipment for failed or unverified prepaid payments.

**Step 4: Create Shiprocket order**
- Send customer and product details.
- Capture Shiprocket order ID and shipment ID.
- Save them in Supabase.

**Step 5: Assign courier**
- Call AWB assignment API.
- Store courier name and AWB number.

**Step 6: Schedule pickup**
- Request pickup.
- Update pickup status.

**Step 7: Tracking**
- Receive webhook updates.
- Update Supabase.
- Display tracking status in React.

**Step 8: Delivery**
- Update the order to Delivered.
- Save delivery timestamp.

## 8. ORDER STATUS MANAGEMENT

Maintain separate payment, order and shipment statuses.

Suggested shipment statuses:

- Pending
- Created
- AWB Generated
- Pickup Scheduled
- Picked Up
- In Transit
- Out for Delivery
- Delivered
- RTO Initiated
- RTO Delivered
- Cancelled
- Exception

Map Shiprocket's actual event/status values into these internal statuses rather than assuming every provider status uses identical wording.

## 9. ENVIRONMENT VARIABLES

Store credentials in backend environment variables.

```env
SHIPROCKET_EMAIL=your_api_user_email
SHIPROCKET_PASSWORD=your_api_user_password

SHIPROCKET_BASE_URL=https://apiv2.shiprocket.in/v1/external

SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

Configure environment variables separately for:

1. Local development (.env)
2. Vercel deployment (Project Settings → Environment Variables)

Never:
- Put Shiprocket credentials in React.
- Commit .env to GitHub.
- Expose the Supabase service-role key to the frontend.
- Store customer PII in application logs unnecessarily.

## 10. ERROR HANDLING AND SECURITY

The integration must handle:

- Invalid credentials.
- Expired tokens.
- Invalid or unserviceable pincodes.
- Missing package dimensions.
- Shipment creation failures.
- AWB assignment failures.
- Pickup scheduling failures.
- Duplicate webhook events.
- API timeouts and rate limits.
- Cancelled and returned shipments.

**Important implementation requirements:**

1. Use a unique internal order reference for Shiprocket order creation.
2. Implement idempotency so retrying a failed request does not create duplicate shipments.
3. Store API request and response logs without exposing passwords, tokens or unnecessary customer information.
4. Verify webhook authenticity using the configured webhook security mechanism.
5. Do not automatically retry irreversible actions without checking the previous response.
6. Use server-side validation for all customer and shipping data.
7. Keep payment status separate from delivery status.

## 11. TESTING REQUIREMENTS

Before production deployment, test the following:

| Test case | Expected result |
|---|---|
| Valid prepaid order | Shipment created |
| Valid COD order | COD shipment created |
| Invalid pincode | Proper serviceability error |
| Unserviceable location | Customer receives appropriate message |
| Invalid API credentials | Authentication error handled |
| Expired token | Token regenerated |
| Duplicate create request | No duplicate shipment |
| AWB generation | AWB saved in Supabase |
| Pickup scheduling | Pickup response saved |
| Tracking webhook | Shipment status updated |
| Delivered shipment | Order marked delivered |
| Failed delivery | Exception/NDR handled |
| Return to Origin | RTO status recorded |
| Cancellation | Cancellation workflow handled |

Test both localhost and Vercel environments.

Use a low-value controlled test order and confirm the actual Shiprocket account behaviour before enabling automatic fulfilment for all customers.

## 12. IMPLEMENTATION PHASES

**Phase 1 – API connectivity**
- Verify Shiprocket credentials.
- Generate token.
- Test API authentication through Postman.
- Test PII access and account permissions.

**Phase 2 – Backend integration**
- Develop Shiprocket service.
- Implement serviceability and shipping rates.
- Implement order creation.
- Implement AWB assignment and pickup scheduling.

**Phase 3 – Database integration**
- Create shipments table.
- Create shipment_events table.
- Store API responses and identifiers.

**Phase 4 – Frontend integration**
- Integrate checkout serviceability.
- Display shipping charges.
- Build order tracking page.
- Display shipment status.

**Phase 5 – Webhook integration**
- Configure webhook URL.
- Process tracking events.
- Update Supabase automatically.

**Phase 6 – Testing and deployment**
- Test localhost.
- Test Vercel.
- Validate COD and prepaid.
- Test delivery, cancellation and RTO.
- Deploy production integration.

## 13. ACCEPTANCE CRITERIA

The integration will be considered complete when:

- [ ] Shiprocket authentication works.
- [ ] Serviceability checks work.
- [ ] Shipping charges can be retrieved.
- [ ] Orders are created in Shiprocket.
- [ ] AWB numbers are generated and saved.
- [ ] Pickup requests work.
- [ ] Shipping labels can be generated.
- [ ] Tracking API works.
- [ ] Webhooks update Supabase.
- [ ] Customer can track orders on Beauty Looks.
- [ ] Admin can view shipment details.
- [ ] COD and prepaid workflows are tested.
- [ ] Duplicate shipment creation is prevented.
- [ ] Local and Vercel environments are tested.

---

## 14. OFFICIAL DOCUMENTATION

Shiprocket API Documentation:

https://apidocs.shiprocket.in/

Shiprocket Postman API Collection:

https://www.postman.com/shiprocketdev/shiprocket-dev-s-public-workspace/documentation/qu05zax/shiprocket-api

Shiprocket API Helpsheet:

https://shiprocket.freshdesk.com/support/solutions/articles/43000337456-shiprocket-api-document-helpsheet

---

**FINAL DEVELOPMENT INSTRUCTION**

Implement Shiprocket as an independent shipping service/module within the existing Beauty Looks backend.

Do not rewrite the existing order management system. Reuse the current Supabase order structure wherever possible and add only the necessary shipment-related tables and fields.

Keep the integration modular so that other shipping providers can be integrated in the future without changing the existing checkout and order management architecture.

The first milestone is to successfully authenticate with Shiprocket and create one controlled test shipment from the Beauty Looks backend.

---

## Codebase Alignment Notes (Actual Repository)

> Added when saving this spec into the repository to highlight where the current codebase differs from the generic Express layout above. Confirm these before writing code.

- **Framework:** This repo is **Next.js 16 (App Router)** with TypeScript (`src/app/api/**`), not a standalone Express `backend/` folder. Following the existing `src/lib/whatsapp/` convention, the modular shipping layer can live under `src/lib/shiprocket/` (or `src/lib/shipping/` with a Shiprocket provider) and route handlers under:
  - `src/app/api/shipping/serviceability/route.ts`
  - `src/app/api/shipping/rates/route.ts`
  - `src/app/api/shipping/create/route.ts`
  - `src/app/api/shipping/assign-awb/route.ts`
  - `src/app/api/shipping/pickup/route.ts`
  - `src/app/api/shipping/track/[orderId]/route.ts`
  - `src/app/api/webhooks/shipping/route.ts`
- **Existing `orders` shipping columns:** Migration `supabase/migrations/020_whatsapp_integration.sql` already added `courier_name`, `tracking_number`, `tracking_url`, `shipped_at`, and `delivered_at` to `public.orders`. Keep those in sync when updating `shipments` so existing order views and WhatsApp shipped/delivered notifications keep working.
- **Next migration number:** Latest migration is `supabase/migrations/022_fix_refresh_metrics_trigger.sql`, so the new `shipments` / `shipment_events` migration should start at `023_...`.
- **Existing order status enum:** `src/lib/orderStatus.ts` currently defines `pending`, `payment_verifying`, `confirmed`, `shipped`, `delivered`, `cancelled`, `failed`. Keep `shipments.shipment_status` separate as specified in Section 8.
- **Token caching on Vercel:** Because Vercel serverless functions are stateless, persist the 10-day Shiprocket bearer token in Supabase (or a server-only table/row) rather than relying solely on in-memory variables.
- **Existing env conventions:** Check existing Supabase env var names in `src/lib/supabase/` before introducing new names.

---

## Implementation Status (Implemented — Dry-Run Safe)

### Agreed Design Decisions
- **Architecture:** Native Next.js 16 App Router (`src/lib/shipping/` + `src/app/api/shipping/*` + `src/app/api/webhooks/shipping/route.ts`).
- **Checkout pricing:** Flat pricing retained (`free ≥ ₹499`, `₹49 below ₹499`); Shiprocket used at checkout for live pincode serviceability + estimated delivery date.
- **Payments:** Checkout remains prepaid-only (Razorpay) for now; Shiprocket service supports `isCod` / `codAmount` cleanly for future COD rollout.
- **Fulfilment trigger:** Admin-triggered in `/admin/orders` (Create Shipment with editable parcel dimensions → optional Compare Couriers / Assign AWB → Schedule Pickup → Generate Label → Sync Tracking → Cancel).
- **Order & email sync:** Shipment updates mirror `courier_name`, `tracking_number`, `tracking_url`, `shipped_at`, and `delivered_at` onto `public.orders`, advance `orders.status` (`shipped` / `delivered`), and trigger Resend shipped/delivered emails. *(WhatsApp automation is temporarily disabled.)*
- **Dry-run & token caching:** Safely runs in dry-run/preview mode until `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` are set. 10-day bearer token is cached in memory and persisted in service-role-only `public.shipping_provider_tokens`.
- **Hybrid Mumbai Self-Delivery Routing:** Orders matching an exact pincode allowlist (`shipping_settings.self_fulfil_pincodes`, editable in `/admin/orders`) skip Shiprocket at checkout (showing `shipping_settings.self_fulfil_eta`, default `1-2 business days`) and default to the **Local Self-Delivery** panel in Admin (`provider = 'self'` inside `shipments` + `shipment_events` + WhatsApp sync). Admin can also click **Ship via Shiprocket instead** on any allowlisted order. Migration: `supabase/migrations/024_self_fulfil_pincodes.sql`.

### Files Added / Updated
- Database migrations: `supabase/migrations/023_shiprocket_integration.sql`, `024_self_fulfil_pincodes.sql`, `027_gst_invoicing_and_shiprocket_docs.sql` *(027 applied live)*
- Core library:
  - `src/lib/shipping/types.ts`
  - `src/lib/shipping/config.ts`
  - `src/lib/shipping/statusMapper.ts`
  - `src/lib/shipping/shiprocketToken.ts`
  - `src/lib/shipping/shiprocketClient.ts`
  - `src/lib/shipping/service.ts`
  - `src/lib/shipping/auth.ts`
  - `src/lib/invoice/gst.ts` & `src/lib/invoice/server.ts`
- API routes:
  - `src/app/api/shipping/serviceability/route.ts` (`POST`, public, rate-limited)
  - `src/app/api/shipping/rates/route.ts` (`POST`, admin-only)
  - `src/app/api/shipping/create/route.ts` (`POST`, admin-only)
  - `src/app/api/shipping/assign-awb/route.ts` (`POST`, admin-only)
  - `src/app/api/shipping/pickup/route.ts` (`POST`, admin-only)
  - `src/app/api/shipping/label/route.ts` (`POST`, admin-only)
  - `src/app/api/shipping/cancel/route.ts` (`POST`, admin-only)
  - `src/app/api/shipping/track/[orderId]/route.ts` (`GET`, owner or admin)
  - `src/app/api/webhooks/shipping/route.ts` (`POST`, `x-api-key` validated against `SHIPROCKET_WEBHOOK_SECRET`)
- Server actions: `src/app/actions/shippingActions.ts`
- UI:
  - `src/app/checkout/page.tsx` (inline pincode serviceability & ETA)
  - `src/components/account/OrderTrackingTimeline.tsx` + `src/app/account/orders/[orderId]/page.tsx`
  - `src/components/admin/OrderShiprocketPanel.tsx` + `src/components/admin/LocalPrintDocuments.tsx` + `src/components/shared/InvoicePrintView.tsx` + `src/app/admin/tabs/OrdersTab.tsx`

### Environment Variables to Configure (`.env.local` & Vercel)

```env
SHIPROCKET_EMAIL=your_api_user_email
SHIPROCKET_PASSWORD=your_api_user_password
SHIPROCKET_BASE_URL=https://apiv2.shiprocket.in/v1/external
SHIPROCKET_PICKUP_LOCATION=Primary
SHIPROCKET_PICKUP_POSTCODE=400080
SHIPROCKET_WEBHOOK_SECRET=your_random_webhook_secret
```

### Manual Go-Live Checklist

Follow these steps in order to switch from dry-run/preview mode to live Shiprocket fulfilment:

- [ ] **1. Verify local production build:** Run `npm run build` in your local terminal (outside any restricted sandbox) to confirm the production bundle compiles cleanly.
- [ ] **2. Apply Supabase migration:** Run `supabase/migrations/023_shiprocket_integration.sql` in your Supabase SQL Editor (or via the Supabase CLI). Confirm `shipping_settings`, `shipping_provider_tokens`, `shipments`, and `shipment_events` are created with RLS enabled.
- [ ] **3. Configure environment variables:** Add the variables above to both `.env.local` (local dev) and **Vercel → Project Settings → Environment Variables**:
  - `SHIPROCKET_EMAIL` — Shiprocket API user email
  - `SHIPROCKET_PASSWORD` — Shiprocket API user password
  - `SHIPROCKET_BASE_URL` — `https://apiv2.shiprocket.in/v1/external`
  - `SHIPROCKET_PICKUP_LOCATION` — exact pickup address nickname configured in Shiprocket (e.g. `Primary`)
  - `SHIPROCKET_PICKUP_POSTCODE` — 6-digit Mumbai warehouse pickup pincode (e.g. `400080`)
  - `SHIPROCKET_WEBHOOK_SECRET` — strong random secret string used to validate incoming webhooks
- [ ] **4. Verify Shiprocket API user & PII access:** Test `/auth/login` and buyer-detail retrieval from both localhost and Vercel, and confirm the API user's Buyer Details Access permission and Allowed IPs behaviour with Shiprocket.
- [ ] **5. Configure Shiprocket webhook:** In Shiprocket Dashboard → **Settings → API → Webhooks**, set:
  - **URL:** `https://<your-domain>/api/webhooks/shipping`
  - **Token / Header (`x-api-key`):** exact value of `SHIPROCKET_WEBHOOK_SECRET`
- [ ] **6. Redeploy on Vercel:** Trigger a fresh deployment after saving Vercel environment variables so the live credentials and webhook secret take effect.
- [ ] **7. Run a controlled end-to-end test order:** Using one low-value prepaid order in `/admin/orders`:
  1. Confirm checkout pincode serviceability shows an ETA.
  2. Click **Create Shiprocket Shipment** (review parcel weight & L/B/H first).
  3. Click **Compare Couriers** → choose a courier (or auto-assign) → **Assign Courier & Generate AWB**.
  4. Click **Schedule Pickup**.
  5. Click **Generate Label** and verify the PDF label opens.
  6. Confirm tracking events appear via webhook (and via **Refresh** / **Sync** fallback).
  7. Confirm `public.orders` reflects courier/AWB/tracking URL/status and triggers the existing WhatsApp shipped/delivered notification.

> **Note:** Until `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` are configured (or while `shipping_settings.dry_run_mode = true`), the integration stays safely in preview/dry-run mode without making live Shiprocket API calls.

---

## Extension: Documents (Label, Invoice, Manifest) & Local Mumbai GST Printing (Implemented)

> Applied migration: `supabase/migrations/027_gst_invoicing_and_shiprocket_docs.sql`.

### Shiprocket API Document Endpoints
- **Shipping Label** *(implemented)*: `POST /courier/generate/label` (`{ shipment_id: number[] }`) → persisted in `shipments.label_url`.
- **Tax Invoice** *(implemented)*: `POST /orders/print/invoice` (`{ ids: string[] }` using `shiprocket_order_id`) → persisted in `shipments.invoice_url`.
- **Manifest Generate** *(implemented)*: `POST /manifests/generate` (`{ shipment_id: number[] }`, auto-retries `{ ids: number[] }` on HTTP `422`, requires AWB + scheduled pickup) → persisted in `shipments.manifest_url`.
- **Manifest Print Fallback** *(implemented)*: `POST /manifests/print` (`{ order_ids: number[] }` using `shiprocket_order_id`) when a manifest was already generated on Shiprocket.
- **Bulk PDFs** *(implemented)*: Batched ID arrays from `/admin/orders` bulk toolbar return a single combined PDF URL per document type.
- **HSN & GST Sync** *(implemented)*: Passes per-item `hsn` and `tax` (GST %) in `POST /orders/create/adhoc` (defaulting to `3304` / `18%` from `site_settings`, with optional per-product overrides on `products`).

### Local Mumbai Self-Delivery Documents (A4, Implemented)
For allowlisted Mumbai orders (`provider = 'self'`), Shiprocket is skipped completely. Admin and customer print flows cover:
1. **GST Tax Invoice** (`InvoicePrintView.tsx`, shared across `/account/orders/[orderId]` and `/admin/orders`) — sequential FY invoice numbers (`BL/26-27/0001`), GST-inclusive CGST + SGST (intra-state Maharashtra `27`) or IGST (inter-state), HSN summary, amount in words, and bank details.
2. **Delivery Label / Slip** (`LocalDeliveryLabelsPrintView`, A4 single or 4-up grid) — sender return details, Order ID & Invoice No., `PREPAID` badge, recipient address/phone, item count, optional rider note.
3. **Rider Dispatch Sheet** (`LocalDispatchSheetPrintView`, A4 checklist) — handover list for bulk-selected local orders with address, phone, item count, rider note, and delivery sign-off checkbox.

### Seller & GST Details (Trade Name Only — No Bank Details)
> Per CGST Rule 46, bank account details / IFSC are **not** mandatory on prepaid B2C e-commerce invoices and are intentionally omitted. Do **not** store or display a personal/legal name either — use **Trade Name only**.

| Field | Value |
| --- | --- |
| Trade Name | `BEAUTY LOOKS` |
| GSTIN | `27AFXPT1740C1Z6` |
| Address | `Room No. 4, Girjabai Chawl, Nahur Village Road, Mulund (W), Mumbai, Maharashtra 400080` |
| State / Code | `Maharashtra` / `27` |
| Default HSN / GST | `3304` / `18%` (per-product override optional) |
| Reverse Charge | `No` |
