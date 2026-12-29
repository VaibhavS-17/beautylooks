# Architecture Overview

Beauty Looks Mumbai is a full-stack e-commerce app built with the **Next.js 16 App Router**, **React 19**, **TypeScript**, and **Supabase** (PostgreSQL + Auth + Storage). It uses **Razorpay** for payments, **Resend** for back-in-stock emails, **Meta WhatsApp Cloud API** for automated WhatsApp notifications and click-to-chat support, and **Zustand** for client-side cart, wishlist, and notification state.

## High-Level System Diagram

```mermaid
flowchart LR
  Browser["Browser (React 19 + Zustand)"]

  subgraph Next["Next.js 16 App Router"]
    Proxy["src/proxy.ts (Auth & Role Gate)"]
    Pages["Pages & Layouts (RSC + Client)"]
    Actions["Server Actions (src/app/actions/)"]
    Webhook["API Routes (/api/webhooks/*, /api/cron/*)"]
    Email["Email Service (src/lib/emailService.ts)"]
    WhatsApp["WhatsApp Service (src/lib/whatsapp/)"]
  end

  subgraph Services["External Services"]
    Supa["Supabase (Postgres, Auth, Storage, RLS)"]
    Razorpay["Razorpay (Payments & Webhooks)"]
    Resend["Resend (Transactional Email)"]
    MetaWA["Meta WhatsApp Cloud API"]
  end

  Browser --> Proxy
  Proxy --> Pages
  Browser --> Actions
  Actions --> Supa
  Actions --> Razorpay
  Actions --> Email
  Actions --> WhatsApp
  Email --> Resend
  WhatsApp --> MetaWA
  Pages --> Supa
  Razorpay --> Webhook
  MetaWA --> Webhook
  Webhook --> Supa
  Webhook --> WhatsApp
  Browser -.->|"Checkout Modal"| Razorpay
```

## Main Layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| **Routing & UI** | `src/app/` | Storefront pages, account portal (`/account/*`), admin console (`/admin/*`), auth pages, and static info pages |
| **Shared Components** | `src/components/` | Grouped by domain: `layout/`, `product/`, `account/`, `admin/`, `shared/` |
| **Route Protection** | `src/proxy.ts` | Default-deny auth guard checking Supabase sessions via `getUser()` and enforcing `role = 'admin'` on `/admin/*` |
| **Mutations / Backend Logic** | `src/app/actions/` | Next.js Server Actions validated with **Zod** and protected by DB-backed rate limiting |
| **Webhooks & Callbacks** | `src/app/api/webhooks/razorpay/route.ts`, `src/app/api/webhooks/whatsapp/route.ts`, `src/app/api/cron/abandoned-carts/route.ts`, `src/app/auth/callback/route.ts` | Razorpay & Meta WhatsApp HMAC-verified webhooks, `CRON_SECRET`-protected abandoned cart reminder job, and Supabase OAuth/recovery code exchange |
| **State & Utilities** | `src/lib/` | Zustand stores (`store.ts`), Supabase client helpers (`supabase/`), email sender (`emailService.ts`), WhatsApp Cloud API integration (`whatsapp/`), rate limiter (`rate-limit.ts`), types (`types.ts`), and static/helper data (`data.ts`) |
| **Database & Security** | `supabase/migrations/` | SQL schema, Row Level Security (RLS) policies, triggers, and RPC functions |

## Route Groups

- **Public Storefront:** `/`, `/products`, `/products/[slug]`, `/blog`, `/blog/[slug]`, `/cart`, `/wishlist`, `/checkout`
- **Public Info Pages:** `/about`, `/contact`, `/faq`, `/shipping`, `/returns`, `/privacy`, `/terms`
- **Auth Pages:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`
- **Customer Account (Protected):** `/account` (redirects to `/account/orders` via `next.config.ts`), `/account/orders`, `/account/orders/[orderId]`, `/account/addresses`, `/account/profile`
- **Admin Console (Admin Role Required):** `/admin` plus dedicated sub-routes for `orders`, `products`, `categories`, `brands`, `discounts`, `blogs`, `faqs`, `reviews`, `messages`, `whatsapp`, and `settings`

> **Heads-up for developers:** `src/proxy.ts` uses a `PUBLIC_ROUTES` allowlist (default-deny). When adding a new public page—or troubleshooting access to `/forgot-password` and `/reset-password`, which are currently not listed there—check `PUBLIC_ROUTES` in `src/proxy.ts`.

## Supabase Client Strategy

The app uses **four** Supabase client helpers in `src/lib/supabase/`, each for a specific context:

| Helper | Where Used | Cookies / Auth | Purpose |
| --- | --- | --- | --- |
| `client.ts` | Client Components | Browser cookies (anon key) | Auth state listeners & client-side reads |
| `server.ts` | Server Components, Server Actions, Route Handlers | Next.js `cookies()` (anon key) | User-scoped queries respecting RLS |
| `public.ts` | Public catalog pages | Stateless, no cookies (anon key) | Allows static rendering (SSG/ISR) without making routes dynamic |
| `admin.ts` | Trusted server-only paths | Service role key (bypasses RLS) | Atomic stock RPCs, webhooks, rate limiting, restock notifications, admin updates |

Never import `admin.ts` into client code—it requires `SUPABASE_SERVICE_ROLE_KEY`.

## State Management & Security Basics

- **Client State (`src/lib/store.ts`):** Three independent Zustand stores:
  - `useCartStore` — cart items, `buyNowItem`, totals, DB sync helpers
  - `useWishlistStore` — saved product IDs, toggle/sync helpers
  - `useNotificationStore` — UI notification state
- **Validation:** Server Actions validate inputs with **Zod** schemas before touching the database.
- **Rate Limiting (`src/lib/rate-limit.ts`):** Uses the Supabase RPC `check_rate_limit` (via `admin.ts`). If `SUPABASE_SERVICE_ROLE_KEY` is missing or the RPC errors, it fails open so local dev still works.
- **Security Headers (`next.config.ts`):** Sets `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, and `Referrer-Policy`. Production builds strip `console.*` calls via `compiler.removeConsole`.
- **Charts & Analytics:** The admin dashboard uses **Recharts** backed by server-side stats RPCs (`get_admin_dashboard_stats`).
