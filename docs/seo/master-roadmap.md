# Master SEO Roadmap (4 Phases)

This roadmap takes **Beauty Looks Mumbai** from a basic storefront to **Amazon / Nykaa-level SEO** in clean, safe steps.

---

## Phase 1 — Critical Fixes & Rich Foundations ✅ (Implemented)

*Goal: Stop blocking Google, remove duplicate confusion, and turn on Google "label cards" (Rich Results) on every key page.*

- [x] **Fix `src/proxy.ts` crawler access** — allow `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/twitter-image`, `/llms.txt`, `/feeds/`, `/categories`, `/brands`, `/skin-type`, `/forgot-password`, `/reset-password` (and exclude `.xml`, `.txt`, `.json` from middleware redirect matcher) so Google is never bounced to `/login`.
- [x] **Create reusable SEO helper (`src/lib/seo.ts`)** — single source of truth for site URL, metadata builder, canonical URLs, safe XSS-escaped JSON-LD builders (`Organization`/`OnlineStore`, `WebSite`, `Product`, `BreadcrumbList`, `FAQPage`, `Article`, `CollectionPage`).
- [x] **Create `<JsonLd />` component (`src/components/shared/JsonLd.tsx`)** — Next.js 16 recommended native `<script type="application/ld+json">` renderer.
- [x] **Upgrade root layout (`src/app/layout.tsx`)** — `title.template`, rich default OpenGraph & Twitter cards, default `robots`, optional env verification tags (`NEXT_PUBLIC_GSC_VERIFICATION`, `NEXT_PUBLIC_BING_VERIFICATION`), plus site-wide `Organization`/`OnlineStore` and `WebSite` (`SearchAction`) schema.
- [x] **Add canonical URLs & richer metadata to core pages** — Homepage (`/`), Shop (`/products`), Product pages (`/products/[slug]`), Blog index (`/blog`), Blog articles (`/blog/[slug]`), About, Contact, FAQ, Shipping, Returns, Privacy, Terms.
- [x] **Add Product Rich Results Schema** — price (INR), sale price, availability (`InStock` / `OutOfStock`), brand, category, SKU fallback, `AggregateRating` + real `Review` entries, India shipping details, 7-day return policy, `BreadcrumbList`, and `FAQPage` (when product/common FAQs exist).
- [x] **Fix Blog Post SEO** — added full `generateMetadata` (title, description, canonical, OpenGraph `article`, Twitter card) + `Article` and `BreadcrumbList` schema on `/blog/[slug]`.
- [x] **Add `FAQPage` schema on `/faq`** — shared FAQ data (`src/lib/faq-data.ts`) so the visible page and Google schema never drift out of sync.
- [x] **Protect private pages with `noindex, nofollow`** — `/login`, `/register`, `/forgot-password`, `/reset-password`, `/wishlist`, `/cart`, `/checkout`, `/account/*`, `/admin/*`.
- [x] **Improve `src/app/robots.ts` & `src/app/sitemap.ts`** — cleaner disallow rules, public client fallback (works even without service role key), proper `lastModified`, and removes duplicate/unhelpful entries.
- [x] **Create plain-English documentation in `docs/seo/`**.

---

## Phase 2 — Nykaa-Style "Aisle" Pages & Smart Internal Links ✅ (Implemented)

*Goal: Give every Category, Brand, and Skin Type its own Google-rankable page, and connect blogs directly to products.*

- [x] **Category pages:** `/categories` hub + `/categories/[slug]` — own H1, SEO intro text, product grid, category FAQs, `BreadcrumbList` + `CollectionPage` + `ItemList` + `FAQPage` schema.
- [x] **Brand pages:** `/brands` hub + `/brands/[slug]` — own H1, brand logo & intro, product grid, `BreadcrumbList` + `CollectionPage` + `ItemList` schema.
- [x] **Skin Type pages:** `/skin-type` hub + `/skin-type/[slug]` — `oily`, `dry`, `combination`, `sensitive`, `all` with helpful skincare tips, matching products, and FAQs.
- [x] **Clean redirects / canonicalization:** `src/proxy.ts` permanently redirects (`308`) legacy `/products?category=<slug>` links straight to `/categories/<slug>` (stripping the query param).
- [x] **Visible Breadcrumb UI component:** Reusable `src/components/shared/Breadcrumbs.tsx` rendered on product, category, brand, skin-type, and blog pages (matches the hidden `BreadcrumbList` schema).
- [x] **Auto-linked Related Products inside Blog Posts:** Smart keyword-matched in-stock product cards rendered inside every `/blog/[slug]` article, plus real cover image rendering.
- [x] **Update `sitemap.ts` & internal links:** Navbar, Homepage categories, Product breadcrumbs/brand links, Footer, and `sitemap.ts` now point directly to `/categories/[slug]`, `/brands/[slug]`, and `/skin-type/[slug]`.
- [x] **Inactive products on `/products/[slug]`:** Returns `404` (`notFound()`) for disabled products (`is_active = false`) — completed in Phase 1.

---

## Phase 3 — Database Upgrade & Admin SEO Editor ✅ (Implemented & Migrated)

*Goal: Give you full control to polish bestsellers without touching code.*

- [x] **Supabase migration ([025_seo_fields.sql](../../supabase/migrations/025_seo_fields.sql))** adding optional columns:
  - `products`: `meta_title`, `meta_description`, `sku`, `gtin` (barcode with digit check), `image_alts` (JSONB array), `ingredients`, `how_to_use`, `benefits` + partial indexes on `sku` & `gtin`
  - `categories`: `meta_title`, `meta_description`, `seo_intro`, `faqs`
  - `brands`: `meta_title`, `meta_description`, `description`, `faqs`
  - `blog_posts`: `meta_title`, `meta_description`, `primary_keyword`, `related_category_slug`
  - `site_settings`: `social_instagram`, `social_facebook`, `social_youtube`, `business_address`, `business_phone`
- [x] **Reusable `<SeoEditorCard />` (`src/components/admin/SeoEditorCard.tsx`)** — optional Google Title (60-char counter), Meta Description (155-char counter), and a **live Google search result preview** wired into Admin Products, Categories, Brands, and Blogs.
- [x] **Wire saved overrides into `generateMetadata` & JSON-LD** — if a custom field is empty, smart automatic defaults kick in automatically; `gtin` & `sku` emit in `Product` schema; custom `how_to_use` & `benefits` render inside `ProductDetailsAccordion`; `related_category_slug` boosts matching products inside blog posts.
- [x] **Product image `alt` text** — per-image alt text inputs in Admin Products (`Media` tab) wired into `ProductGallery` with clean automatic fallback.

---

## Phase 4 — Google Shopping Feed, AI Search & Analytics ✅ (Implemented!)

*Goal: Appear on Google Shopping, ChatGPT/Perplexity, WhatsApp previews, and measure real ₹ revenue from Google.*

- [x] **Google Merchant Center XML Feed** (`/feeds/google-merchant.xml` — [route.ts](../../src/app/feeds/google-merchant.xml/route.ts)) — live RSS 2.0 XML catalog of active products (ID, title, description, link, image, extra images, price, sale price, availability, brand, GTIN/MPN/`identifier_exists`, condition, India shipping). Also compatible with Meta/Instagram Catalog!
- [x] **AI Search file** (`/llms.txt` — [route.ts](../../src/app/llms.txt/route.ts)) — dynamic Markdown overview of Beauty Looks Mumbai, store facts, categories, brands, skin types, active products with INR prices, and guides for ChatGPT, Perplexity, and Google AI Overviews.
- [x] **Dynamic OpenGraph image** ([opengraph-image.tsx](../../src/app/opengraph-image.tsx)) — branded 1200×630 luxury social preview card used as the default for WhatsApp/Instagram/Facebook links when a page doesn't have its own photo.
- [x] **Analytics & Verification Hooks** — optional env variables wired end-to-end:
  - `NEXT_PUBLIC_GA_ID` (`GoogleAnalytics.tsx` + `src/lib/analytics.ts` tracking `view_item`, `add_to_cart`, `begin_checkout`, and `purchase`!)
  - `NEXT_PUBLIC_GSC_VERIFICATION` (Google Search Console)
  - `NEXT_PUBLIC_BING_VERIFICATION` (Bing Webmaster Tools)
- [x] **Store Contact & Social Schema Wiring** — `/admin/settings` now edits Instagram, Facebook, YouTube, business street address, and public phone, emitted automatically into Google's `OnlineStore` JSON-LD (`sameAs`, `streetAddress`, `telephone`).
- [ ] **Post-Deploy Owner Actions** (follow [launch-and-tools-checklist.md](./launch-and-tools-checklist.md)):
  - Add `NEXT_PUBLIC_GSC_VERIFICATION`, `NEXT_PUBLIC_BING_VERIFICATION`, and `NEXT_PUBLIC_GA_ID` in Vercel when ready
  - Submit `sitemap.xml` in Search Console & Bing
  - Submit `/feeds/google-merchant.xml` in Google Merchant Center
  - Verify Google Business Profile (Mulund West / Mumbai `400080`) & run a live PageSpeed Insights check on mobile.
