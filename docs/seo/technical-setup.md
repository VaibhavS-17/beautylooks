# Technical SEO Setup (Reference)

This document explains *how* Phase 1 SEO works under the hood in **Beauty Looks Mumbai** (Next.js 16 App Router + Supabase).

---

## Key Files

| File | Responsibility |
| --- | --- |
| `src/lib/seo.ts` | Single source of truth for `SITE_URL`, `SITE_NAME`, `absoluteUrl()`, `truncateMeta()`, `buildMetadata()`, `NO_INDEX_METADATA`, and all JSON-LD schema builders |
| `src/components/shared/JsonLd.tsx` | Server component that outputs `<script type="application/ld+json">` using XSS-safe escaping (`<` → `\u003c`), matching Next.js 16's official guide |
| `src/lib/catalog.ts` | Shared `CATALOG_CARD_SELECT`, `CatalogCardProduct` type, and `mapProductCard()` mapper used by category, brand, skin-type, and blog pages |
| `src/lib/skin-types.ts` | Skin type metadata, skincare routine tips, and FAQs powering `/skin-type` and `/skin-type/[slug]` |
| `src/components/shared/Breadcrumbs.tsx` | Reusable accessible breadcrumb trail rendered visibly on product, aisle, and blog pages |
| `src/components/product/CollectionPageView.tsx` | Shared Nykaa-style aisle landing page layout for categories, brands, and skin types |
| `src/lib/faq-data.ts` | Shared FAQ list used by both the visible `/faq` page AND its `FAQPage` JSON-LD schema |
| `src/proxy.ts` | Public route allowlist updated so Googlebot can always fetch `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/feeds/*`, OG images, and future aisle routes without being redirected to `/login` |
| `src/app/robots.ts` | Crawl rules + `sitemap.xml` pointer |
| `src/app/feeds/google-merchant.xml/route.ts` | Live Google Merchant Center / Meta Catalog RSS 2.0 XML product feed (1h cache) |
| `src/app/llms.txt/route.ts` | Dynamic `llms.txt` Markdown catalog summary for AI search engines (ChatGPT, Perplexity, Google AI Overviews) |
| `src/app/opengraph-image.tsx` | Branded 1200×630 fallback OpenGraph social preview image generated with `next/og` |
| `src/lib/analytics.ts` & `src/components/shared/GoogleAnalytics.tsx` | Optional GA4 loader + e-commerce event tracking (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`) |
| `src/app/sitemap.ts` | Dynamic XML sitemap (static pages, `/categories/*`, `/brands/*`, `/skin-type/*`, active products, published blogs) |
| `src/app/layout.tsx` | Root `metadata` (`metadataBase`, `title.template`, default OG/Twitter, verification env hooks) + global `Organization`/`OnlineStore` and `WebSite` (`SearchAction`) JSON-LD |

---

## Environment Variables for SEO

Add these to `.env.local` (and Vercel Project Settings) whenever you're ready:

```env
# Live canonical domain (no trailing slash)
NEXT_PUBLIC_APP_URL=https://beautylooksmumbai.com

# Optional: Search Console & Bing verification codes (content="..." value only)
NEXT_PUBLIC_GSC_VERIFICATION=
NEXT_PUBLIC_BING_VERIFICATION=

# Optional: Google Analytics 4 measurement ID (e.g. G-XXXXXXXXXX)
NEXT_PUBLIC_GA_ID=
```

> **Tip:** Never put `https://` at the end with a trailing slash — `src/lib/seo.ts` strips trailing slashes automatically just in case.

---

## Structured Data (JSON-LD) Map

| Route | Schemas Rendered |
| --- | --- |
| All pages (`layout.tsx`) | `OnlineStore` (with Mumbai address/areaServed + India shipping info) + `WebSite` (`SearchAction` pointing to `/products?search=...`) |
| `/categories` & `/categories/[slug]` | `CollectionPage` + `ItemList` + `BreadcrumbList` (+ `FAQPage` on detail pages) |
| `/brands` & `/brands/[slug]` | `CollectionPage` + `ItemList` + `BreadcrumbList` |
| `/skin-type` & `/skin-type/[slug]` | `CollectionPage` + `ItemList` + `BreadcrumbList` (+ `FAQPage` on detail pages) |
| `/products` | `CollectionPage` + `BreadcrumbList` |
| `/products/[slug]` | `Product` (Offer in INR, availability, brand, category, SKU fallback, `shippingDetails`, `hasMerchantReturnPolicy`, `AggregateRating` + up to 5 real `Review` items) + `BreadcrumbList` + `FAQPage` (if product/common FAQs exist) |
| `/blog` | `CollectionPage` + `BreadcrumbList` |
| `/blog/[slug]` | `Article` (headline, description, image, author, publisher, `datePublished`, `dateModified`) + `BreadcrumbList` |
| `/faq` | `FAQPage` (exact same questions/answers rendered visibly on the page) |

### Important Google Schema Rules Followed
- **No fake reviews:** `AggregateRating` and `Review` are only emitted when `reviewCount > 0`.
- **Matches visible content:** `FAQPage` on `/faq` reads from the same `FAQ_ITEMS` array as the UI.
- **XSS-safe output:** Every JSON-LD block escapes `<` as `\u003c` via `safeJsonLd()`.
- **Native `<script>` tag:** Per Next.js 16 docs, JSON-LD uses a native `<script type="application/ld+json">` tag, not `next/script`.

---

## Canonical & Indexing Rules

- **Indexable public pages** get an explicit `alternates.canonical` pointing to their exact clean URL (no tracking params).
- **Private / utility / auth pages** export `NO_INDEX_METADATA` (`robots: { index: false, follow: false }`):
  - `/login`, `/register`, `/forgot-password`, `/reset-password`
  - `/wishlist`, `/cart`, `/checkout`
  - `/account/*` (via `src/app/account/layout.tsx`)
  - `/admin/*` (via `src/app/admin/layout.tsx`)
- Note: `robots.txt` disallows `/account/`, `/admin/`, `/checkout/`, `/cart/`, `/api/`, `/login`, `/register`, `/forgot-password`, `/reset-password`. Keeping `noindex` too ensures pages stay out of Google even if another site links to them.

---

## Important Note on `src/proxy.ts`

Previously, `src/proxy.ts` used a default-deny `PUBLIC_ROUTES` list that **did not** include `/robots.txt` or `/sitemap.xml`. That meant automated crawlers requesting `/robots.txt` or `/sitemap.xml` could get redirected to `/login`.

Now:
1. The matcher explicitly skips static/metadata extensions (`xml`, `txt`, `json`, `webmanifest`, images, fonts, CSS, JS).
2. `PUBLIC_ROUTES` also explicitly allows `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/twitter-image`, `/icon`, `/apple-icon`, `/llms.txt`, `/feeds`, `/categories`, `/brands`, `/skin-type`, `/forgot-password`, and `/reset-password`.

---

## How to Test Your SEO After Deploying

1. **Check `robots.txt` & `sitemap.xml`:**
   - Open `https://beautylooksmumbai.com/robots.txt` — must show `Allow: /` and `Sitemap:` (NOT a login page!).
   - Open `https://beautylooksmumbai.com/sitemap.xml` — must show valid XML with your products, categories, and blogs.
2. **Test Rich Results (stars, price, FAQs):**
   - Go to https://search.google.com/test/rich-results
   - Paste any product URL, blog URL, and `/faq` URL.
   - Look for green checkmarks under **Product**, **Breadcrumbs**, **Article**, and **FAQ**.
3. **Test All Schema Types:**
   - Go to https://validator.schema.org/
4. **Test WhatsApp / Social Previews:**
   - Share a product or blog URL in a private WhatsApp chat or check with https://opengraph.dev/.
5. **Check Speed & Mobile SEO:**
   - Go to https://pagespeed.web.dev/ and test your homepage + a product page (Mobile tab first!).
