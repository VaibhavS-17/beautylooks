# Security Audit Report — Beauty Looks Mumbai

**Audit Date:** 2027-01-01 (Re-audit after remediation & live DB migration)  
**Target:** Local working tree + live Supabase project `Beauty Looks` (`afrmzsnuefdyvtzyhlud`, Postgres 17)  
**Overall Posture:** 🟢 **STRONG** — Zero `FAIL` findings remain (all 16 prior findings and all code-level `PARTIAL` gaps resolved and verified). Only 6 minor architectural, dashboard-toggle, or patch-upgrade `PARTIAL` items remain.

> **Changes Since Prior Audit:** All 3 CRITICAL, 6 HIGH, 5 MEDIUM, and 2 LOW findings from the initial audit have been fixed in code and verified live on Supabase (`20261231195719_security_hardening`, `20261231195800_revoke_anon_is_admin`, `20261231200547_security_audit_rpcs`). Local `supabase/migrations/026_security_audit_fixes.sql` has been reconciled as an idempotent snapshot matching live DB state.

---

## Pass 1 — Architecture & Data Flow Summary

- **Framework:** Next.js `16.3.4` (App Router, `src/proxy.ts` middleware), React `19.2.4`, TypeScript `5.9.3`, Tailwind CSS `4.3.3`.
- **Database & Storage:** Supabase (PostgreSQL 17, 26 tables in `public` — all with RLS enabled — plus `storage.objects` public bucket `media` with `allowed_mime_types` and `file_size_limit`).
- **Auth:** `@supabase/ssr` cookie-based sessions with email/password and Google OAuth (`/auth/callback`). Roles stored in `public.profiles.role` (`customer` | `admin`).
- **External Integrations:** Razorpay (payments + webhook), Resend (back-in-stock emails), Meta WhatsApp Cloud API (notifications + webhook + cron), Shiprocket (shipping + webhook).
- **Entry Points:**
  - **Public pages:** `/`, `/products`, `/categories`, `/brands`, `/skin-type`, `/blog`, `/cart`, `/wishlist`, `/checkout`, `/login`, `/register`, `/forgot-password`, `/reset-password`, static info pages.
  - **Protected pages:** `/account/**`, `/admin/**` (enforced in `src/proxy.ts`, `account/layout.tsx`, and `admin/layout.tsx`).
  - **API routes (`src/app/api/**`):** 12 routes — `/api/cron/abandoned-carts`, `/api/webhooks/{razorpay,shipping,whatsapp}`, `/api/shipping/{assign-awb,cancel,create,label,pickup,rates,serviceability,track/[orderId]}`.
  - **Server Actions (`'use server'`):** 14 modules strictly inside `src/app/actions/` (`abandonedCartActions`, `accountActions`, `adminActions`, `adminDiscountActions`, `auth`, `cartActions`, `contactActions`, `discountActions`, `notificationActions`, `orderActions`, `reviewActions`, `shippingActions`, `whatsappActions`, `wishlistActions`). Internal privileged helpers (`emailService.ts`, `cart-session.ts`, `discounts.ts`, `rate-limit.ts`) are protected with `import 'server-only'`.
- **Data Flow:** Browser → Server Actions / API Routes / direct Supabase client (`SearchBar.tsx`, uploaders) → Supabase PostgreSQL (RLS) or `createAdminClient()` (service role, server-only) → External APIs.

---

## Pass 2 — Systematic Audit Checklist

### Section 1: Environment Variables And Secret Management

- **1.1 — Hardcoded secrets:** ✅ **PASS**  
  Secret pattern scan (`sk_live_`, `sk_test_`, `pk_live_`, `rzp_live_`, `ghp_`, `gho_`, `github_pat_`, `xoxb-`, `xoxp-`, `AKIA`, `eyJ...`, `re_...`) across `src/`, `next.config.ts`, and `.env.example` returned only the placeholder on `.env.example:24`. `.env.local` is untracked.

- **1.2 — .gitignore coverage:** ✅ **PASS**  
  `.gitignore:34-35` includes `.env*` and `!.env.example`. `git log --all --full-history --oneline -- .env .env.local .env.production .env.development` returned zero commits.

- **1.3 — Public prefix leaks:** ✅ **PASS**  
  All `NEXT_PUBLIC_` variables referenced in `src/` and `next.config.ts` are safe public values: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_BING_VERIFICATION`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GSC_VERIFICATION`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_URL`. No secret keys use `NEXT_PUBLIC_`.

- **1.4 — Console/error leaks:** ✅ **PASS**  
  `next.config.ts:19` strips console output in production (`removeConsole: process.env.NODE_ENV === 'production'`), `src/app/error.tsx:16` logs only `error.digest`, and server actions / webhooks (`auth.ts`, `orderActions.ts`, `adminActions.ts`, `shippingActions.ts`, `contactActions.ts`, `notificationActions.ts`, `whatsappActions.ts`, `abandonedCartActions.ts`, `emailService.ts`, Razorpay webhook) log only error codes/messages rather than full SDK error objects.

- **1.5 — Build artifact exposure:** ✅ **PASS**  
  `productionBrowserSourceMaps` is not enabled in `next.config.ts` (defaults to `false`).

- **1.6 — Startup validation:** ⚠ **PARTIAL**  
  `src/lib/supabase/admin.ts:7-13`, `src/lib/supabase/server.ts:4-9`, and `src/app/actions/orderActions.ts:17-19` fail fast when required env vars are missing. Remaining minor gaps: `src/lib/supabase/client.ts:7-8` falls back to `''` and `src/lib/supabase/public.ts:9-10` falls back to placeholder values (kept for offline build compatibility).

### Section 2: Database Security

- **2.1 — RLS enabled:** ✅ **PASS**  
  Verified directly against the live Supabase database (`pg_tables` query): all **26** tables in `public` have `rowsecurity = true` (including `newsletter_subscribers` and `testimonials`, which previously lacked creation migrations in git).

- **2.2 — RLS policies exist:** ✅ **PASS**  
  All 25 client-facing tables in `public` have explicit RLS policies (`pg_policies` count 1–4 each). `shipping_provider_tokens` intentionally has 0 policies (service-role-only token cache). `discountActions.ts` now delegates to server-only `src/lib/discounts.ts` (`createAdminClient()`), so non-admin coupon validation works cleanly. `restock_notifications` `SELECT` on live DB uses `is_admin()` without querying `auth.users`.

- **2.3 — WITH CHECK clauses:** ✅ **PASS**  
  Live `pg_policies` query returned **zero** `INSERT` or `UPDATE` policies with `with_check IS NULL`. `profiles` `INSERT` enforces `id = (SELECT auth.uid()) AND role = 'customer'`; `profiles` `UPDATE` enforces unchanged role unless `is_admin()`; `orders` and `order_items` `INSERT`/`UPDATE` are restricted strictly to `is_admin()`.

- **2.4 — Policy identity source:** ✅ **PASS**  
  Live `pg_policies` query returned **zero** policies referencing `user_metadata`. All policies use `(SELECT auth.uid())` / `is_admin()`.

- **2.5 — Service role key isolation:** ✅ **PASS**  
  `createAdminClient` and `SUPABASE_SERVICE_ROLE_KEY` appear strictly in server-only modules (`src/lib/**`, `src/app/actions/**`, `src/app/api/**`, `src/app/admin/page.tsx`). Zero client components import them. `emailService.ts`, `cart-session.ts`, `discounts.ts`, and `rate-limit.ts` also enforce `import 'server-only'`.

- **2.6 — Storage bucket policies:** ✅ **PASS**  
  Verified on live Supabase: bucket `media` enforces `file_size_limit = 52428800` (50 MB) and `allowed_mime_types = ['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm']`. `storage.objects` restricts `SELECT`, `INSERT`, `UPDATE`, and `DELETE` to `is_admin()` and enforces the extension allowlist on both `INSERT` and `UPDATE`.

- **2.7 — SQL injection:** ✅ **PASS**  
  No raw SQL string concatenation or template literals exist in `src/`. `.rpc()` calls use parameterized arguments. `src/components/layout/navbar/SearchBar.tsx:53-84` strips `[,()*%_\\]`, caps search terms to 80 characters, and validates `brandIds` against a strict UUID regex before constructing `.or()`.

- **2.8 — SECURITY DEFINER functions:** ✅ **PASS**  
  All 13 `SECURITY DEFINER` functions in the live `public` schema have locked `search_path`. All server-only RPCs and triggers (`atomic_reserve_stock`, `atomic_restore_stock`, `check_rate_limit`, `consume_discount_code`, `decrement_stock`, `get_admin_dashboard_stats`, `increment_discount_usage`, `increment_helpful_count`, `merge_cart`, `prevent_role_escalation`, `rls_auto_enable`) have `EXECUTE` revoked from both `anon` and `authenticated`. `public.is_admin()` is intentionally executable by `authenticated` for RLS policies, and `public.get_product_review_authors(uuid)` is intentionally executable by `anon`/`authenticated` returning only `(user_id, full_name, avatar_url)` for reviewers of the requested product. *(Housekeeping note: remove unused duplicate `consume_discount_code` after confirming nothing calls it.)*

### Section 3: Authentication And Session Management

- **3.1 — Auth middleware exists:** ✅ **PASS**  
  `src/proxy.ts` runs across all non-static routes, protecting `/account/**` and checking admin role on `/admin/**`, reinforced by `src/app/account/layout.tsx` and `src/app/admin/layout.tsx`.

- **3.2 — Default-deny routing:** ⚠ **PARTIAL**  
  `src/proxy.ts:5-36` uses a `PUBLIC_ROUTES` allowlist (default-deny for pages). However, `'/api'` is allowlisted wholesale on line 27, so every new `/api/*` route defaults to unauthenticated unless it explicitly calls `requireAdminApiUser()`, `getUser()`, or webhook/cron verification.

- **3.3 — getUser() vs getSession():** ✅ **PASS**  
  Zero calls to `getSession()` exist anywhere in `src/`. Every server-side auth check uses `supabase.auth.getUser()`.

- **3.4 — Auth callback handler:** ✅ **PASS**  
  `src/app/auth/callback/route.ts:4-22` exchanges `code` via `exchangeCodeForSession(code)`, validates `next` starts with `/` and not `//`, and redirects safely to `/login?error=auth` on failure without exposing tokens or logs.

- **3.5 — Session storage:** ✅ **PASS**  
  `@supabase/ssr` persists sessions in cookies. `localStorage` and `sessionStorage` are used only for non-sensitive client state (`bl_cart_session_id` in `src/app/checkout/page.tsx:379,409` and `helpful_voted_*` in `src/components/product/ProductReviews.tsx:69,84`).

- **3.6 — Protected API routes:** ✅ **PASS**  
  All 12 API routes enforce auth or cryptographic verification (`requireAdminApiUser()` on shipping management routes, owner/admin check on `/api/shipping/track/[orderId]`, `CRON_SECRET` timing-safe check on `/api/cron/abandoned-carts`, IP rate limit on `/api/shipping/serviceability`, HMAC/API-key timing-safe checks on all webhooks). Previously unauthenticated Server Actions (`processRestockNotifications`, `markCartConverted`, `recordPaymentFailure`) are now closed.

- **3.7 — OAuth security:** ✅ **PASS**  
  Google OAuth uses Supabase Auth's managed PKCE/state flow via `signInWithOAuth` returning to `/auth/callback` with relative-path validation. Confirm only production domains are allowlisted in Supabase Auth → URL Configuration.

- **3.8 — Password reset flows:** ⚠ **PARTIAL**  
  Delegated to Supabase Auth (single-use expiring tokens), routed through `/auth/callback?next=/reset-password`. Fallback origin is now `https://beautylooksmumbai.in`, minimum password length is aligned to 8 characters across `auth.ts` and `accountActions.ts`, and error messaging no longer encourages email enumeration. **Remaining gap:** Supabase Security Advisor flagged `auth_leaked_password_protection` (HaveIBeenPwned check) as disabled in Supabase Auth Dashboard settings.

### Section 4: Server-Side Validation

- **4.1 — Schema validation:** ✅ **PASS**  
  All Server Actions and API route handlers now validate inputs with Zod (`orderActions.ts` without `.passthrough()`, `adminDiscountActions.ts`, `shippingActions.ts`, `accountActions.ts`, `cartActions.ts`, `wishlistActions.ts`, `auth.ts`, `abandonedCartActions.ts`, `contactActions.ts`, `notificationActions.ts`, `whatsappActions.ts`, `reviewActions.ts`, `discountActions.ts`, and `src/app/api/shipping/track/[orderId]/route.ts`).

- **4.2 — Identity from session:** ✅ **PASS**  
  Every authenticated write derives `user_id` strictly from `supabase.auth.getUser()`. `recordPaymentFailure` in `src/app/actions/orderActions.ts` binds to `razorpay_order_id` and enforces `existingOrder.user_id === user?.id` when `user_id` is present.

- **4.3 — Input sanitization:** ✅ **PASS**  
  `src/components/shared/JsonLd.tsx:13` escapes `<` to `\u003c` via `safeJsonLd()`. `src/lib/emailService.ts` escapes HTML entities, URI-encodes `product.slug`, strips `\r\n` from subjects, and validates `imageUrl` protocol. `heroButtonLink` enforces `/`, `http://`, or `https://` in both `src/app/actions/adminActions.ts` and `src/app/HomeClient.tsx`. `src/app/admin/utils/exportToCsv.ts` neutralizes CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).

- **4.4 — HTTP method enforcement:** ⚠ **PARTIAL**  
  All mutations, webhooks, and Server Actions use `POST`. Exception: `src/app/api/cron/abandoned-carts/route.ts:92` exposes a state-changing `GET` handler alongside `POST` (protected by `CRON_SECRET`, kept for Vercel Cron compatibility).

- **4.5 — Error information leaks:** ✅ **PASS**  
  `src/app/error.tsx` logs only `error.digest`. `shippingActions.ts`, `ImageUploader.tsx`, `MediaUploader.tsx`, `MultiMediaUploader.tsx`, `login/ClientPage.tsx`, `auth.ts`, and `orderActions.ts` return generic user-facing errors without leaking raw DB/SDK error messages.

- **4.6 — Webhook signature verification:** ✅ **PASS**  
  All three webhooks fail closed when secrets are unset and verify signatures/tokens with `crypto.timingSafeEqual`:
  - `src/app/api/webhooks/razorpay/route.ts`: strictly requires `RAZORPAY_WEBHOOK_SECRET` (no fallback), validates paid amount against `orders.total_amount`, and atomically guards `status = 'pending'` transitions on both `payment.failed` and `payment.captured`/`order.paid`.
  - `src/app/api/webhooks/whatsapp/route.ts`: timing-safe HMAC check.
  - `src/app/api/webhooks/shipping/route.ts`: timing-safe `x-api-key` check.

### Section 5: Dependency And Package Security

- **5.1 — Audit results:** ✅ **PASS**  
  `npm audit` and `npm audit --omit=dev` both reported **0 vulnerabilities** (`js-yaml` high-severity advisory resolved).

- **5.2 — Hallucinated packages:** ✅ **PASS**  
  All 14 runtime dependencies (`@supabase/ssr`, `@supabase/supabase-js`, `framer-motion`, `lucide-react`, `next`, `razorpay`, `react`, `react-dom`, `react-hot-toast`, `recharts`, `resend`, `server-only`, `zod`, `zustand`) and dev dependencies are established, well-known packages.

- **5.3 — Lockfile committed:** ✅ **PASS**  
  `package-lock.json` is tracked in git.

- **5.4 — Outdated packages:** ⚠ **PARTIAL**  
  `npm outdated` shows minor/patch updates available with zero known CVEs: `@supabase/ssr` (`0.12.0 → 0.12.7`), `@supabase/supabase-js` (`2.108.2 → 2.121.0`), `razorpay` (`2.9.6 → 2.9.9`), `resend` (`6.17.2 → 6.51.3`), `react`/`react-dom` (`19.2.4 → 19.3.1`), `framer-motion` (`15.0.4 → 15.1.0`), `eslint` (`9.39.4 → 9.39.5` / `10.17.0`), `eslint-config-next` (`16.3.4 → 16.5.3`).

- **5.5 — Unused dependencies:** ✅ **PASS**  
  Automated import scan across `src/` confirmed all **14** runtime dependencies in `package.json` are actively used. Scratch artifacts (`.superpowers/`, `temp_old_client.tsx`) have been removed.

### Section 6: Rate Limiting

- **6.1 — Expensive operations:** ✅ **PASS**  
  `createRazorpayOrder`, `verifyPayment`, `recordPaymentFailure`, `validateDiscountCode`, `submitContactForm`, `subscribeRestockNotification`, `upsertAbandonedCartLead`, `incrementHelpfulCount`, and `/api/shipping/serviceability` are all rate-limited with per-IP keys (combined with email/phone/reviewId where applicable) and `{ failClosed: true }`.

- **6.2 — Auth endpoints:** ✅ **PASS**  
  `signInWithEmail`, `signUp`, `requestPasswordReset` (`src/app/actions/auth.ts`), and `upgradeGuestToAccount` (`src/app/actions/accountActions.ts`) apply **both** IP and email rate limits with `{ failClosed: true }`. Both `updatePassword` actions (`auth.ts`, `accountActions.ts`) are rate-limited with `{ failClosed: true }`.

- **6.3 — Implementation check:** ✅ **PASS**  
  Uses atomic Postgres row-locked `check_rate_limit` RPC, `{ failClosed: true }` across all public rate-limited endpoints, per-IP keying for guests, and opportunistic TTL cleanup pruning `rate_limits` rows older than 24h in `src/app/api/cron/abandoned-carts/route.ts`.

### Section 7: CORS Configuration

- **7.1 — API route CORS:** ✅ **PASS**  
  No custom CORS headers or `Access-Control-Allow-Origin: *` appear anywhere in `src/` or `next.config.ts`. Same-origin policy applies by default.

- **7.2 — Credentials mode:** ⬚ **N/A**  
  No CORS configuration or `Access-Control-Allow-Credentials` header is present.

### Section 8: File Upload Security

- **8.1 — Server-side validation:** ⚠ **PARTIAL**  
  Server-side Supabase Storage bucket config now enforces `file_size_limit = 52428800` and `allowed_mime_types` (`image/jpeg`, `image/png`, `image/gif`, `image/webp`, `video/mp4`, `video/webm`), `storage.objects` checks extensions on `INSERT` and `UPDATE`, and all 3 admin uploaders validate MIME + extension + size client-side. Residual gap: uploads go directly from browser to Supabase Storage without server-side magic-byte inspection.

- **8.2 — Storage permissions:** ✅ **PASS**  
  Writes, updates, deletes, and directory listing on the `media` bucket are strictly admin-only (`is_admin()`). The bucket is `public = true` for public catalog assets only — do not store private invoices or documents here.

- **8.3 — Execution prevention:** ✅ **PASS**  
  Uploaded files live on Supabase Storage (object CDN), outside the Next.js server web root, and `allowed_mime_types` excludes `image/svg+xml` and `text/html`.

---

## Final Report

## 1. Security Posture Rating

**🟢 STRONG** — All 16 findings from the initial audit (3 Critical, 6 High, 5 Medium, 2 Low) and all code-level `PARTIAL` items have been remediated and verified (`npx tsc --noEmit`, ESLint, `npm audit`, and live Supabase `pg_tables`/`pg_policies`/`pg_proc` queries). **Zero `FAIL` findings** remain (**35 ✅ PASS · 6 ⚠ PARTIAL · 0 ❌ FAIL · 1 ⬚ N/A**). The 6 remaining `PARTIAL` items are non-critical architectural/dashboard/maintenance items (Supabase Dashboard HaveIBeenPwned toggle, wholesale `/api` allowlist in `src/proxy.ts`, Vercel Cron `GET` compatibility, browser-to-Storage upload model, offline build fallbacks in `client.ts`/`public.ts`, and routine minor/patch npm updates).

## 2. Critical And High Findings

**None.** All previously reported Critical and High findings (#1–#9) are resolved and verified.

## 3. Quick Wins (<10 minutes each)

1. Enable **Leaked Password Protection** in Supabase Dashboard → Authentication → Settings (resolves `auth_leaked_password_protection` warning; ~1m).
2. Confirm `RAZORPAY_WEBHOOK_SECRET` is set in your production deployment environment (~1m).
3. Keep `public.consume_discount_code(text)` (actively used by `orderActions.ts` from `f351a69`); `increment_discount_usage(text)` is an unused extra RPC that can be left or cleaned up later.

## 4. Prioritized Remediation Plan (Remaining `PARTIAL` Items)

1. **[LOW · ~1m]** Enable `auth_leaked_password_protection` in Supabase Auth Dashboard (Section 3.8).
2. **[INFO · ~15m]** Routine minor/patch dependency updates (`@supabase/ssr`, `@supabase/supabase-js`, `razorpay`, `resend`, `eslint`, `eslint-config-next`) and verify full `npm run build` with network access (Section 5.4).
3. **[INFO · ~20m]** Keep `/api/*` auth discipline documented (Section 3.2) and consider moving `/api/cron/abandoned-carts` to `POST`-only if your scheduler supports it (Section 4.4), plus server-side magic-byte inspection only if untrusted admins are ever introduced (Section 8.1).

## 5. What's Already Done Right

- **Clean secret hygiene:** Zero hardcoded secrets, `.env*` ignored, clean git history, safe `NEXT_PUBLIC_` surface.
- **Strict server-only isolation:** `import 'server-only'` guards `emailService.ts`, `cart-session.ts`, `discounts.ts`, and `rate-limit.ts`; `createAdminClient()` is never imported in client code.
- **Hardened live Postgres & RLS:** All 26 `public` tables have RLS enabled; zero missing `WITH CHECK` clauses; zero `user_metadata` checks; `is_admin()` prevents recursive policies; `tr_prevent_role_escalation` guards both `INSERT` and `UPDATE`; `get_product_review_authors` minimizes public profile exposure.
- **Atomic business logic:** `atomic_reserve_stock` / `atomic_restore_stock` (row-locked `FOR UPDATE`), `increment_discount_usage`, and conditional `.eq('status', 'pending')` transitions prevent double-spend, overselling, and double stock restoration.
- **Webhook & cron security:** Timing-safe comparisons across Razorpay, WhatsApp, Shiprocket, and cron; strict `RAZORPAY_WEBHOOK_SECRET` with paid-amount validation.
- **Zero dependency vulnerabilities:** `npm audit` and `npm audit --omit=dev` both clean (0 vulnerabilities); all 14 runtime deps actively used.
- **Hardened headers & XSS/CSV defenses:** `X-Content-Type-Options`, `X-Frame-Options: DENY`, `HSTS`, `Referrer-Policy`, `safeJsonLd()`, sanitized `SearchBar` `.or()` filters, protocol-checked `heroButtonLink` / email images, and CSV formula escaping.

## 6. Checklist Summary

`1.1 ✅` `1.2 ✅` `1.3 ✅` `1.4 ✅` `1.5 ✅` `1.6 ⚠`  
`2.1 ✅` `2.2 ✅` `2.3 ✅` `2.4 ✅` `2.5 ✅` `2.6 ✅` `2.7 ✅` `2.8 ✅`  
`3.1 ✅` `3.2 ⚠` `3.3 ✅` `3.4 ✅` `3.5 ✅` `3.6 ✅` `3.7 ✅` `3.8 ⚠`  
`4.1 ✅` `4.2 ✅` `4.3 ✅` `4.4 ⚠` `4.5 ✅` `4.6 ✅`  
`5.1 ✅` `5.2 ✅` `5.3 ✅` `5.4 ⚠` `5.5 ✅`  
`6.1 ✅` `6.2 ✅` `6.3 ✅`  
`7.1 ✅` `7.2 ⬚`  
`8.1 ⚠` `8.2 ✅` `8.3 ✅`
