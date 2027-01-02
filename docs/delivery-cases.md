# Delivery Cases — Beauty Looks Mumbai

End-to-end QA scenarios covering shipping rules, order fulfillment lifecycle, courier/tracking updates, Shiprocket PDFs, Local Mumbai A4 delivery documents, customer tracking & GST invoices, order lifecycle notifications (Resend email active; WhatsApp automation currently paused), Meta delivery-status webhooks, and post-delivery returns/refunds.

- For broader e-commerce, auth, payment, coupon, admin, and security test cases, see **[test-cases.md](./test-cases.md)**.
- Steps work for **manual QA / store owners** with optional **Dev / DB Verification** checks.

---

## Priority & Status Key

| Priority | Meaning |
| --- | --- |
| **P0** | Critical delivery, status integrity, tracking, or notification path |
| **P1** | Important operational, webhook, or policy verification case |
| **P2** | Secondary edge case or formatting check |

Status: `[ ]` Pending · `[x]` Pass · `[!]` Fail · `[-]` Blocked / N/A

---

## Order Delivery Lifecycle (Reference)

```mermaid
flowchart LR
  P[pending] --> PV[payment_verifying]
  P --> C[confirmed]
  P --> F[failed]
  P --> X[cancelled]
  PV --> C
  PV --> F
  PV --> X
  C --> S[shipped]
  C --> X
  S --> D[delivered]
```

| Current Status | Allowed Next Statuses (Admin) | Terminal? |
| --- | --- | :---: |
| `pending` | `payment_verifying`, `confirmed`, `failed`, `cancelled` | No |
| `payment_verifying` | `confirmed`, `failed`, `cancelled` | No |
| `confirmed` | `shipped`, `cancelled` | No |
| `shipped` | `delivered` | No |
| `delivered` | *(none)* | Yes |
| `cancelled` | *(none)* | Yes |
| `failed` | *(none)* | Yes |

### Store Shipping & Returns Policy Summary
- **Shipping fee:** Free at subtotal **≥ ₹499**; flat **₹49** below ₹499.
- **Processing time:** Within 24 business hours from Mumbai warehouse.
- **Delivery estimates:** Mumbai & Thane: **2–4 business days**; Rest of India: **4–6 business days**.
- **Returns window:** **7 days** from delivery (unopened, unused, original packaging/seals intact).
- **Transit-damaged / wrong item:** Report within **48 hours** with packaging photos.
- **Refund timeline:** **5–7 business days** to original payment method after quality inspection.
- **Non-returnable:** Opened skincare, used cosmetics, and clearance items (hygiene policy).

---

## Summary Matrix

| Category | Prefix | P0 | P1 | P2 | Total |
| --- | --- | :---: | :---: | :---: | :---: |
| A. Shipping Fee & Eligibility Rules | `DC-SHP` | 2 | 1 | 1 | 4 |
| B. Order Confirmation & Dispatch Workflow | `DC-ORD` | 3 | 3 | 1 | 7 |
| C. Customer Order Tracking, Stepper & Invoice | `DC-TRK` | 2 | 3 | 1 | 6 |
| D. State Machine, Cancellation & Payment Failure | `DC-STS` | 3 | 2 | 1 | 6 |
| E. WhatsApp Order Notification Delivery | `DC-WA` | 2 | 4 | 1 | 7 |
| F. Meta WhatsApp Delivery-Status Webhook | `DC-WHK` | 2 | 4 | 1 | 7 |
| G. Post-Delivery Returns, Refunds & Reviews | `DC-RET` | 1 | 3 | 1 | 5 |
| H. End-to-End Golden Delivery Scenarios | `DC-E2E` | 3 | 0 | 0 | 3 |
| **Total** | | **18** | **20** | **7** | **45** |

---

## A. Shipping Fee & Eligibility Rules

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-SHP-01` | P0 | Order below ₹499 incurs ₹49 shipping | Item priced ₹299 | 1. Add item to cart and open `/checkout`.<br>2. Check subtotal, shipping, and total.<br>3. Complete order and open invoice view. | Checkout shows **Shipping: ₹49**. Order total includes ₹49. Invoice shows shipping as `₹49`. | `calculatedTotal < 499` → `shippingCharge = 49`. | [ ] |
| `DC-SHP-02` | P0 | Order at or above ₹499 qualifies for Free Shipping | Items totaling exactly ₹499 and ₹1,200 | Test checkout with subtotal ₹499 and again with ₹1,200. | Both show **Shipping: Free / ₹0**. No shipping fee charged in Razorpay modal. | Verify `orders.total_amount` matches free shipping calculation. | [ ] |
| `DC-SHP-03` | P1 | Free shipping evaluated on product subtotal before coupon/UPI discount | Subtotal ₹500, coupon `SAVE10` (10% off) | Apply `SAVE10` and select UPI at `/checkout`. | Shipping remains **₹0** because product subtotal (₹500) is `≥ ₹499`. Coupon and 2% UPI discount apply cleanly on top. | Matches `orderActions.ts` calculation order. | [ ] |
| `DC-SHP-04` | P2 | Mumbai vs Rest of India shipping page estimates | None | Open `/shipping` and check coverage copy. | Mumbai & Thane displays **2–4 Business Days**; Rest of India displays **4–6 Business Days**; free shipping threshold says **₹499**; processing says **24 business hours**. | N/A | [ ] |

---

## B. Order Confirmation & Dispatch Workflow

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-ORD-01` | P0 | Mark confirmed order as Shipped WITH full tracking meta | Confirmed order in `/admin/orders` | 1. Change status dropdown to **Shipped**.<br>2. In **Mark Order Shipped** modal, enter Courier (`BlueDart`), AWB (`BD123456789`), Tracking URL (`https://www.bluedart.com/track/BD123456789`).<br>3. Confirm. | Order status updates to `shipped`. Courier, AWB, and tracking URL persist after page reload. `shipped_at` timestamp is set. | SQL: `SELECT status, courier_name, tracking_number, tracking_url, shipped_at FROM orders WHERE id = '<id>';` | [ ] |
| `DC-ORD-02` | P0 | Mark confirmed order as Shipped WITHOUT optional tracking fields | Confirmed order in `/admin/orders` | 1. Select **Shipped**.<br>2. Leave Courier, AWB, and Tracking URL blank.<br>3. Confirm. | Order transitions to `shipped` cleanly with `NULL` tracking fields and valid `shipped_at`. WhatsApp `order_shipped` uses graceful fallbacks. | Confirm no validation error requires optional fields. | [ ] |
| `DC-ORD-03` | P0 | Mark shipped order as Delivered | Shipped order in `/admin/orders` | 1. Select **Delivered**.<br>2. Confirm prompt. | Order transitions to `delivered`; `delivered_at` timestamp saved; WhatsApp `order_delivered` notification triggered. | SQL: `SELECT status, delivered_at FROM orders WHERE id = '<id>';` | [ ] |
| `DC-ORD-04` | P1 | Tracking URL protocol validation | Confirmed order in `/admin/orders` | Open Shipped modal and enter `javascript:alert(1)` or `www.bluedart.com/track` (no `http://` or `https://`). | Server rejects update with: `"Tracking URL must start with http:// or https://"`. Status remains `confirmed`. | Matches regex `/^https?:\/\//i` in `updateOrderStatusAdmin`. | [ ] |
| `DC-ORD-05` | P1 | Shipped modal trims whitespace around tracking fields | Confirmed order | Enter `"  Delhivery  "`, `"  DLV999  "`, `"  https://www.delhivery.com/track/DLV999  "`. | Saved values are trimmed with no leading/trailing spaces. | SQL: verify `courier_name = 'Delhivery'`, `tracking_number = 'DLV999'`. | [ ] |
| `DC-ORD-06` | P1 | Bulk mark multiple confirmed orders as Shipped | 2+ confirmed orders | Select checkboxes for confirmed orders → bulk action `shipped` → confirm. | Selected orders transition to `shipped` and update UI cleanly. | Check `orders.status = 'shipped'` and `shipped_at` on each order. | [ ] |
| `DC-ORD-07` | P2 | Full shipping address visible to admin for packing | Confirmed order (with address line 1, line 2, city, state, pincode, phone) | Open order details in `/admin/orders`. | Complete shipping address, customer phone, email, and item quantities/names display clearly for packing label creation. | Check `orders.shipping_address` JSON matches UI display. | [ ] |

---

## C. Customer Order Tracking, Stepper & Invoice

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-TRK-01` | P0 | Stepper reflects every order stage accurately | Orders in `pending`, `confirmed`, `shipped`, `delivered`, and `cancelled` | Open `/account/orders/[orderId]` for each status. | - `pending`: step 1 (**Order Placed**)<br>- `confirmed`: step 2 (**Confirmed**)<br>- `shipped`: step 3 (**Shipped**)<br>- `delivered`: step 4 (**Delivered**)<br>- `cancelled`: red **Order Cancelled** badge (no progress bar). | Matches `getStepIndex` in `src/app/account/orders/[orderId]/page.tsx`. | [ ] |
| `DC-TRK-02` | P0 | Tracking details & button appear once shipped | Order in `shipped` status with `courier_name`, `tracking_number`, `tracking_url` | Open `/account/orders/[orderId]`. | Shows **Courier**, **AWB / Tracking #**, and **Track Shipment** button opening `tracking_url` in a new tab (`rel="noopener noreferrer"`). | Confirm block hides when all 3 fields are null. | [ ] |
| `DC-TRK-03` | P1 | Printable A4 Invoice visibility & content | Orders in `pending`, `failed`, `cancelled`, `confirmed`, `shipped`, `delivered` | Open `/account/orders/[orderId]` for each status and inspect **Print Invoice** button / print preview. | Invoice available for `confirmed`, `shipped`, `delivered`. Hidden for `pending`, `failed`, `cancelled`. Print preview renders clean A4 GST Tax Invoice with Trade Name (`BEAUTY LOOKS` — no legal name, no bank/IFSC details), GSTIN (`27AFXPT1740C1Z6`), Mulund (W) Mumbai 400080 address, sequential FY Invoice No. (`BL/26-27/0001`), Place of Supply, `Reverse Charge: No`, HSN summary, GST-inclusive CGST+SGST (Maharashtra) / IGST (inter-state) split, shipping, and total. | Matches `InvoicePrintView.tsx` status check & `027_gst_invoicing_and_shiprocket_docs.sql`. | [ ] |
| `DC-TRK-03A` | P1 | Local Mumbai Delivery Label (4-up A4) & Rider Dispatch Sheet | 2+ confirmed local Mumbai orders | In `/admin/orders`, print single **Delivery Label** and bulk **Labels** / **Dispatch Sheet**. | Single & 4-up A4 labels show `BEAUTY LOOKS` (no legal name), Order/Inv #, `PREPAID` badge, recipient address/phone, item count, rider note, and dashed cut lines. Dispatch sheet lists all selected local orders with delivery sign-off checkbox. | Re-printing never increments `orders.invoice_number`. | [ ] |
| `DC-TRK-03B` | P1 | Shiprocket Label, Invoice & Manifest PDFs (single & bulk) | Live Shiprocket order(s) with AWB + scheduled pickup | In `/admin/orders`, click **Invoice** / **Manifest** / **Label** per order and in bulk toolbar with mixed Local + Shiprocket selection. | Combined PDF URL opens for eligible Shiprocket orders; URLs persist in `shipments.label_url`, `invoice_url`, `manifest_url`; Local/dry-run/ineligible orders are skipped with accurate toast counts. | Verify `POST /orders/create/adhoc` forwards `hsn` and `tax`. | [ ] |
| `DC-TRK-04` | P1 | Track Support WhatsApp click-to-chat button | Logged-in customer viewing order | Click **Track Support** on `/account/orders/[orderId]`. | Opens `https://wa.me/<support_number>?text=...` prefilled with `"Hi, I would like to track my order: <order.id>"`. | Verify number matches `site_settings.whatsapp_support_number`. | [ ] |
| `DC-TRK-05` | P1 | Shipping address fallback for incomplete snapshots | Order with missing `fullName`/`phone`/`line1` in `shipping_address`, user has default saved address | Open `/account/orders/[orderId]`. | Page populates missing fields from user's default address (or `profiles` name/phone) instead of displaying blank Ship To block. | Matches fallback logic in `src/app/account/orders/[orderId]/page.tsx`. | [ ] |
| `DC-TRK-06` | P2 | Mobile layout for order stepper & header | Viewport `375px` wide | Open `/account/orders/[orderId]` on mobile. | Stepper labels wrap cleanly without horizontal overflow; Order ID breaks cleanly; action buttons remain tappable. | Inspect at 375×812 in DevTools. | [ ] |

---

## D. State Machine, Cancellation & Payment Failure

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-STS-01` | P0 | Valid transition: `pending` → `payment_verifying` → `confirmed` | Order in `pending` | 1. Admin moves `pending` → `payment_verifying`.<br>2. Admin moves `payment_verifying` → `confirmed`. | Both transitions succeed and persist. | SQL: verify `orders.status = 'confirmed'`. | [ ] |
| `DC-STS-02` | P0 | Invalid backward/skip transitions rejected | Orders in `confirmed`, `shipped`, `delivered`, `cancelled`, `failed` | Attempt:<br>- `confirmed` → `delivered` (skipping `shipped`)<br>- `shipped` → `cancelled`<br>- `delivered` → `shipped`<br>- `cancelled` → `confirmed`<br>- `failed` → `confirmed` | Every invalid transition returns `"Invalid transition from <current> to <next>"` and leaves status unchanged. | Verify against `validTransitions` map in `updateOrderStatusAdmin`. | [ ] |
| `DC-STS-03` | P0 | Payment failure restores reserved stock | Order in `pending` with reserved qty = 2 | Trigger payment failure via checkout modal (`recordPaymentFailure`) OR Razorpay `payment.failed` webhook. | Order moves to `failed`, `failed_at` populated, and `products.stock_quantity` increases back by `2`. | SQL: verify `orders.status = 'failed'` and `products.stock_quantity`. | [ ] |
| `DC-STS-04` | P1 | Cancel confirmed order before dispatch | Order in `confirmed` | Admin updates status to **Cancelled** and confirms danger modal. | Order moves to `cancelled`. WhatsApp `order_cancelled` notification triggers (referencing 5–7 business day refund window for prepaid orders). | Check `orders.status = 'cancelled'` and `whatsapp_logs` (`event_type = 'order_cancelled'`). | [ ] |
| `DC-STS-05` | P1 | Cancel pending order | Order in `pending` | Admin updates status to **Cancelled**. | Order moves to `cancelled`; `order_cancelled` WhatsApp notification triggers. | Check `whatsapp_logs`. | [ ] |
| `DC-STS-06` | P2 | Calling `recordPaymentFailure` on non-pending order rejected | Order already `confirmed` or `delivered` | Invoke `recordPaymentFailure` for that order ID. | Returns `{ success: false, error: 'Order cannot be marked as failed.' }`; status and stock unchanged. | Guarded by `existingOrder.status !== 'pending'`. | [ ] |

---

## E. WhatsApp Order Notification Delivery

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-WA-01` | P0 | `order_confirmed` + `admin_new_order` on payment success | Valid phone in `shipping_address`, admin alert number configured | Complete payment verification (or `payment.captured` webhook). | Two logs created:<br>1. Customer `order_confirmed` (name, short 8-char order ID, INR amount, order URL)<br>2. Admin `admin_new_order` (short ID, customer, amount, item count, admin URL). | SQL: `SELECT event_type, recipient_phone, status FROM whatsapp_logs WHERE order_id = '<id>';` | [ ] |
| `DC-WA-02` | P0 | `order_shipped` and `order_delivered` notifications | `notify_order_shipped = true`, `notify_order_delivered = true` | 1. Mark order shipped with courier + tracking URL.<br>2. Mark order delivered. | Shipped message includes courier name and tracking URL (or order URL fallback). Delivered message includes short order ID and order URL. | Verify template params match `TEMPLATE_REGISTRY` in `src/lib/whatsapp/templates.ts`. | [ ] |
| `DC-WA-03` | P1 | Dry-run vs Live mode behavior | Toggle `dry_run_mode` in `/admin/whatsapp` | Run order confirmation in dry-run, then switch to live (with Meta env vars). | Dry-run inserts `whatsapp_logs` row with `status = 'dry_run'` and no Meta call. Live sends via Graph API and stores `meta_message_id` (`wamid.*`). | Verify `orders.whatsapp_status` updates accordingly. | [ ] |
| `DC-WA-04` | P1 | Disabled event toggle skips notification gracefully | Set `notify_order_shipped = false` in `/admin/whatsapp` | Mark confirmed order as `shipped`. | Order status still updates to `shipped` normally (fail-open). No outbound shipped WhatsApp message sent. | Confirm `skipped` or no `sent` entry for that event. | [ ] |
| `DC-WA-05` | P1 | Automatic notifications are idempotent | Confirmed order with existing `order_confirmed` log | Trigger `verifyPayment` AND `order.paid` webhook for the same order. | Second automatic trigger returns `duplicate` — customer only receives **1** confirmation message. | Check `whatsapp_logs` count for that order + automatic idempotency key. | [ ] |
| `DC-WA-06` | P1 | Admin manual resend from `/admin/orders` | Existing order in `/admin/orders` | Choose event (`confirmed` / `shipped` / `delivered` / `cancelled` / `failed`) and click Resend WhatsApp. | Calls `resendOrderWhatsApp` with `isManual: true`; sends new message even if previously sent; updates `whatsappStatus` badge and shows confirmation alert. | Verify new row in `whatsapp_logs` with `triggered_by = 'admin'`. | [ ] |
| `DC-WA-07` | P2 | Indian phone normalization formats | Checkout with `9876543210`, `09876543210`, `+91 98765 43210` | Create orders with each format. | All three normalize to `919876543210` in `whatsapp_logs.recipient_phone`. | Matches `normalizeIndianPhone` in `src/lib/whatsapp/phone.ts`. | [ ] |

---

## F. Meta WhatsApp Delivery-Status Webhook

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-WHK-01` | P0 | GET webhook verification handshake | `WHATSAPP_WEBHOOK_VERIFY_TOKEN` set | 1. Send `GET /api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=<valid>&hub.challenge=12345`.<br>2. Repeat with wrong token. | Valid request returns HTTP `200` with plain text body `12345`. Invalid returns HTTP `403`. | Verify `Content-Type: text/plain` on `200`. | [ ] |
| `DC-WHK-02` | P0 | Invalid `x-hub-signature-256` rejected | `WHATSAPP_APP_SECRET` set | Send `POST /api/webhooks/whatsapp` with bad/missing HMAC header. | Returns HTTP `401 { "error": "Invalid signature" }`. No `whatsapp_logs` rows modified. | Signature format must be `sha256=<hmac_hex>`. | [ ] |
| `DC-WHK-03` | P1 | Monotonic status progression (`sent → delivered → read`) | `whatsapp_logs` row with `meta_message_id = 'wamid.TEST1'` | Send signed status webhooks in order: `sent` → `delivered` → `read`. | Row updates sequentially with `sent_at`, `delivered_at`, and `read_at` timestamps populated. | SQL: `SELECT status, sent_at, delivered_at, read_at FROM whatsapp_logs WHERE meta_message_id = 'wamid.TEST1';` | [ ] |
| `DC-WHK-04` | P1 | Out-of-order regression ignored | Row currently at `read` | Send older signed webhook with `status: "delivered"` or `"sent"`. | Status remains **`read`** (rank check prevents downgrade). | Matches `STATUS_RANK` in `src/app/api/webhooks/whatsapp/route.ts`. | [ ] |
| `DC-WHK-05` | P1 | Delivery `failed` records error code & details | Row currently at `sent` | Send signed webhook with `status: "failed"`, `errors: [{ code: 131026, error_data: { details: "Message undeliverable" } }]`. | Row updates to `status = 'failed'`, `failed_at`, `error_code = '131026'`, `error_message = 'Message undeliverable'`. Visible in `/admin/whatsapp`. | SQL: verify `error_code` and `error_message`. | [ ] |
| `DC-WHK-06` | P1 | Late `failed` does NOT overwrite `delivered` or `read` | Row currently at `delivered` or `read` | Send signed webhook with `status: "failed"`. | Status stays `delivered` / `read`; error fields remain null. | Guarded in `whatsapp/route.ts`. | [ ] |
| `DC-WHK-07` | P2 | Unknown `meta_message_id` or empty statuses array | Signed webhook payload | Send payload with unknown `wamid.*` or no `statuses[]`. | Returns HTTP `200 { "status": "ok" }` with no errors or DB corruption. | Safe for Meta retries & non-status webhook events. | [ ] |

---

## G. Post-Delivery Returns, Refunds & Reviews

| ID | Priority | Case | Preconditions | Steps | Expected Result | Dev / DB Verification | Status |
| --- | :---: | --- | --- | --- | --- | --- | :---: |
| `DC-RET-01` | P0 | Review unlocks only after `delivered` status | Customer order moves `confirmed` → `shipped` → `delivered` | Check PDP review form at each stage. | Form locked while `confirmed` and `shipped`. Form unlocks immediately once order is `delivered`. Submitting saves review and displays on PDP. | Matches `orders.status IN ('delivered', 'Delivered')` in `reviewActions.ts`. | [ ] |
| `DC-RET-02` | P1 | 7-day unopened return eligibility check | Delivered order within 7 days, product unopened & seal intact | Review `/shipping` & `/returns` criteria and submit support inquiry via `/contact` or WhatsApp support. | Policy clearly confirms eligibility for unopened/unused items in original packaging within **7 days** of delivery. | Verify `contact_messages` logs return request for admin follow-up. | [ ] |
| `DC-RET-03` | P1 | 48-hour transit-damaged / wrong item policy | Order delivered < 48 hours ago | Check `/shipping` returns section. | Clearly instructs customer to notify within **48 hours** with packaging photos for expedited replacement. | N/A | [ ] |
| `DC-RET-04` | P1 | Hygiene exclusion for opened/sampled cosmetics | Delivered opened skincare/cosmetic item | Check `/shipping` & `/returns` non-returnable policy. | Both pages clearly state opened skincare / used cosmetics / clearance items cannot be returned due to hygiene regulations. | N/A | [ ] |
| `DC-RET-05` | P2 | Refund timeline & original-method policy | Return approved after inspection | Check `/shipping` & `/returns` refund wording. | Both pages state prepaid refunds return to original payment method within **5–7 business days** after quality inspection. | Support contact `hello@beautylooksmumbai.in` displayed on `/returns`. | [ ] |

---

## H. End-to-End Golden Delivery Scenarios

Run these 3 complete walkthroughs before launch or major releases:

| ID | Priority | Scenario | Steps | End-to-End Pass Criteria | Status |
| --- | :---: | --- | --- | --- | :---: |
| `DC-E2E-01` | P0 | **Mumbai Prepaid Free-Shipping Full Lifecycle** | 1. Log in as customer, add ₹650 item to cart.<br>2. Checkout with Mumbai pincode, UPI (2% off), shipping = ₹0.<br>3. Complete Razorpay Test payment.<br>4. Admin opens `/admin/orders` → Marks **Shipped** with Courier + AWB + `https://...` URL.<br>5. Customer opens `/account/orders/[id]` → verifies stepper, tracking button, WhatsApp Track Support, and printable A4 invoice.<br>6. Admin marks **Delivered**.<br>7. Simulate Meta webhook `sent → delivered → read`.<br>8. Customer posts verified review on PDP. | Correct pricing & free shipping charged; stock decremented accurately; all 3 WhatsApp events logged/delivered; webhook statuses advance cleanly without downgrade; invoice prints cleanly; review unlocks only after `delivered`. | [ ] |
| `DC-E2E-02` | P0 | **Rest-of-India Guest Order (< ₹499 + Coupon + Standard Card)** | 1. Open incognito window (guest).<br>2. Add ₹299 item; verify shipping = ₹49.<br>3. Apply valid coupon `SAVE10` and select Standard payment (no 2% UPI discount).<br>4. Complete checkout with non-Mumbai pincode and valid 10-digit phone.<br>5. Admin confirms order in `/admin/orders`, checks full packing address, exports CSV, marks **Shipped** (blank optional tracking), then **Delivered**. | `orders.user_id` is `NULL`; `coupon usage_count` incremented by 1; ₹49 shipping charged; CSV includes order; WhatsApp messages normalize phone to `91...` and handle blank tracking gracefully. | [ ] |
| `DC-E2E-03` | P0 | **Payment Failure Recovery & Retry Flow** | 1. Note product `stock_quantity` (e.g., `2`).<br>2. Opt in to abandoned cart WhatsApp reminder at `/checkout` (qty `1`).<br>3. Start Razorpay checkout and force **Payment Failed**.<br>4. Verify order = `failed`, stock restored to `2`, and `payment_failed` WhatsApp logged.<br>5. Re-open checkout and complete payment successfully.<br>6. Complete delivery lifecycle to `delivered`. | Failed attempt never locks stock permanently; retry succeeds and decrements stock to `1`; abandoned cart lead marks `recovered` linked to the successful order ID; no duplicate `order_confirmed` notification sent. | [ ] |
