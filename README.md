<p align="center">
  <img src="public/images/brand/logo.png" alt="Beauty Looks Mumbai" width="180" />
</p>

<h1 align="center">Beauty Looks Mumbai</h1>

<p align="center">
  <strong>Simple &bull; Genuine &bull; Affordable</strong><br />
  Full-stack beauty &amp; skincare e-commerce platform built with Next.js 16, Supabase, and Razorpay.
</p>

---

## Documentation Index

For how the project is structured and works under the hood:

- **[docs/README.md](./docs/README.md)** — Documentation overview
- **[docs/architecture.md](./docs/architecture.md)** — System diagram, layers, route groups, Supabase clients, and state/security basics
- **[docs/flows.md](./docs/flows.md)** — Diagrams for checkout/Razorpay, auth, cart & wishlist sync, admin management, restock alerts, and fulfilment/GST invoicing
- **[docs/database.md](./docs/database.md)** — Simplified ER diagram, table list, RPC functions, RLS summary, and migration notes (`001`–`027`)
- **[docs/shiprocket-integration.md](./docs/shiprocket-integration.md)** — Shiprocket API integration, Invoice/Manifest PDFs, Local Mumbai GST invoicing, env vars, and go-live checklist

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16 (App Router), React 19, TypeScript 5 |
| **Styling** | Tailwind CSS 4 |
| **State** | Zustand 5 (cart, wishlist, notifications) |
| **Backend & DB** | Supabase (PostgreSQL, Auth, Storage, RLS) |
| **Payments** | Razorpay (Checkout + HMAC-verified webhooks) |
| **Email** | Resend (batched back-in-stock notifications) |
| **WhatsApp** | Meta WhatsApp Cloud API (order updates, alerts, recovery, click-to-chat) |
| **Validation** | Zod 4 |
| **Charts & UI** | Recharts 3, Lucide React, React Hot Toast |

---

## Key Features

- **Storefront:** Home hero, category & brand browsing, product filtering/search, product detail pages, blog, FAQ, and static policy pages.
- **Shopping:** Cart & wishlist (instant local Zustand state that syncs to Supabase when signed in), live stock checks, coupon codes, and shipping calculation (free at ₹499+, otherwise ₹49).
- **Payments:** Server-side price validation, atomic stock reservation, 2% UPI discount, Razorpay checkout modal, signature verification, and webhook reconciliation (`payment.captured`, `order.paid`, `payment.failed`).
- **Accounts:** Email auth, OAuth/password-reset callback (`/auth/callback`), order history, saved addresses, and profile management.
- **Back-in-Stock Alerts:** Customers can subscribe on out-of-stock items; restocking from `0` to `> 0` triggers batched Resend emails and optional opted-in WhatsApp alerts.
- **WhatsApp Integration:** Automated order lifecycle notifications, abandoned cart recovery cron, admin alerts, Meta delivery-status webhook, dry-run logging, floating click-to-chat button, PDP inquiry button, and dedicated `/admin/whatsapp` console.
- **Admin Console (`/admin`):** Role-gated management for orders, products, categories, brands, discounts, blogs, FAQs, reviews, contact messages, and site settings, with dashboard charts and CSV export.

---

## Project Structure

```text
beautylooks/
├── docs/                  # Project documentation
├── public/                # Static brand and product images
├── scripts/               # Seed & image optimization scripts
├── src/
│   ├── app/
│   │   ├── actions/       # Server Actions (orders, shipping, auth, cart, wishlist, admin, etc.)
│   │   ├── api/           # API routes (shipping, webhooks, cron, unsubscribe)
│   │   ├── auth/          # Auth callback & confirmation routes
│   │   ├── admin/         # Role-gated admin console
│   │   ├── account/       # Protected customer portal
│   │   └── ...            # Storefront, checkout, blog, auth & info pages
│   ├── components/        # Domain components (layout, product, account, admin, shared)
│   ├── lib/
│   │   ├── supabase/      # 4 helpers: client, server, public, admin
│   │   ├── shipping/      # Shiprocket client, token cache & hybrid routing
│   │   ├── invoice/       # GST Rule 46 math, phone/ID formatting & FY numbering RPC
│   │   ├── store.ts       # Zustand stores
│   │   ├── emailService.ts
│   │   ├── rate-limit.ts
│   │   ├── types.ts
│   │   └── data.ts
│   └── proxy.ts           # Default-deny route & admin role protection
└── supabase/
    └── migrations/        # SQL schema, RLS policies, triggers & RPCs (001–019)
```

---

## Getting Started

### Prerequisites

- **Node.js** 20+ (and `npm`)
- A **Supabase** project
- **Razorpay** test/live API keys (for checkout)
- **Resend** API key (optional locally, needed for back-in-stock emails)

### Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env.local`** in the project root using the variables listed below.

3. **Apply database migrations:**
   Run the SQL files in `supabase/migrations/` in alphabetical order (`001` through `019`, including both `016_*` files) in your Supabase SQL editor or via the Supabase CLI.

4. **Start the dev server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Environment Variables

Configure these in `.env.local` (and in your hosting provider for production):

| Variable | Required | Where Used | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Client & Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Client & Server | Supabase public anon key (subject to RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server only | Privileged key for atomic stock RPCs, webhooks, rate limiting, and restock emails |
| `RAZORPAY_KEY_ID` | Yes | Server (passed to modal) | Razorpay key ID for creating orders and opening checkout |
| `RAZORPAY_KEY_SECRET` | Yes | Server only | Razorpay secret for order creation and signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | Recommended | Server only | Secret for `x-razorpay-signature` verification (falls back to `RAZORPAY_KEY_SECRET` if unset) |
| `RESEND_API_KEY` | For emails | Server only | Resend API key for sending back-in-stock emails |
| `FROM_EMAIL` | Optional | Server only | Sender address for Resend (defaults to `Beauty Looks <onboarding@resend.dev>`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Server only | Base URL for password reset links and email links |
| `WHATSAPP_SUPPORT_NUMBER` | Optional | Client & Server | Fallback public click-to-chat number (default `918879655807`) |
| `WHATSAPP_PHONE_NUMBER_ID` | For live WhatsApp | Server only | Meta Cloud API Phone Number ID |
| `WHATSAPP_ACCESS_TOKEN` | For live WhatsApp | Server only | Meta permanent System User access token |
| `WHATSAPP_APP_SECRET` | For WA webhook | Server only | Meta App Secret for `x-hub-signature-256` verification |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | For WA webhook | Server only | Verify token for Meta webhook GET handshake |
| `WHATSAPP_ADMIN_ALERT_NUMBERS` | Optional | Server only | Comma-separated fallback admin WhatsApp alert numbers |
| `CRON_SECRET` | For abandoned-cart cron | Server only | Bearer token protecting `/api/cron/abandoned-carts` |
| `SHIPROCKET_EMAIL` | For live Shiprocket | Server only | Shiprocket API user email |
| `SHIPROCKET_PASSWORD` | For live Shiprocket | Server only | Shiprocket API user password |
| `SHIPROCKET_BASE_URL` | Optional | Server only | Shiprocket API base URL (defaults to `https://apiv2.shiprocket.in/v1/external`) |
| `SHIPROCKET_PICKUP_LOCATION` | For live Shiprocket | Server only | Exact pickup address nickname in Shiprocket (defaults to `Primary`) |
| `SHIPROCKET_PICKUP_POSTCODE` | For live serviceability | Server only | 6-digit warehouse pickup pincode |
| `SHIPROCKET_WEBHOOK_SECRET` | For shipping webhook | Server only | Secret matched against `x-api-key` on `/api/webhooks/shipping` |

---

## Scripts

### `package.json` Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production bundle |
| `npm run start` | Run the production server |
| `npm run lint` | Run ESLint |

### Utility Scripts (`scripts/`)

- `scripts/seed.ts` — Basic sample catalog seeding script
- `scripts/seed-real-data.ts` — Real catalog seeding script
- `scripts/optimize-images.mjs` — Local image optimization helper

*(Note: verify required env vars and RLS policies before running seed scripts against a live database.)*

---

## Contact

- **Phone:** [8879655807](tel:+918879655807)
- **WhatsApp:** [Chat with us](https://wa.me/918879655807)
- **Email:** hello@beautylooksmumbai.in
- **Instagram:** [@beauty.looks.mumbai](https://instagram.com/beauty.looks.mumbai)

## License

© 2026 Beauty Looks Mumbai. All rights reserved.
