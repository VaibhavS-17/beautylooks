# Free Google Setup & Launch Checklist

You can do all of this for **₹0** once your site is live on `https://beautylooksmumbai.in`. No paid SEO tools required to start!

---

## 0. Match Primary Domain in Vercel (Critical — 2 min)

Make sure your **primary domain** in Vercel matches `NEXT_PUBLIC_APP_URL` (`https://beautylooksmumbai.in`) with **no redirect loop**:

1. Open **Vercel → Project Settings → Domains**.
2. Set **`beautylooksmumbai.in`** (without `www`) as the primary domain, and redirect **`www.beautylooksmumbai.in` → `beautylooksmumbai.in`** (308).
3. If you prefer `www` as primary instead, set `NEXT_PUBLIC_APP_URL=https://www.beautylooksmumbai.in` in Vercel and redeploy.

> **Why this matters:** Your canonical tags, `sitemap.xml`, `robots.txt`, and Google Merchant feed all point to `NEXT_PUBLIC_APP_URL`. If that URL redirects to `www`, Google sees a canonical/redirect mismatch and slows down indexing.

---

## 1. Google Search Console (Do This First! — 10 min)

Think of this as your direct line to Google.

1. Go to https://search.google.com/search-console
2. Click **Add property** → choose **URL prefix** → enter `https://beautylooksmumbai.in`.
3. Under **Other verification methods**, pick **HTML tag**.
4. Copy **only** the code inside `content="..."` (not the whole `<meta>` tag).
5. Add it to Vercel Environment Variables (and `.env.local`):
   ```env
   NEXT_PUBLIC_GSC_VERIFICATION=paste_your_code_here
   ```
6. Redeploy your site, then click **Verify** in Search Console.
7. Once verified, open **Sitemaps** (left menu) → enter `sitemap.xml` → click **Submit**.
8. Use **URL Inspection** to paste your homepage and top 3 products → click **Request Indexing**.

---

## 2. Bing Webmaster Tools (Covers Bing, DuckDuckGo & ChatGPT Search — 5 min)

1. Go to https://www.bing.com/webmasters
2. Click **Sign in** → choose **"Import from Google Search Console"** (easiest — 1 click!).
3. If importing manually, copy the verification code into:
   ```env
   NEXT_PUBLIC_BING_VERIFICATION=paste_your_code_here
   ```
4. Confirm `sitemap.xml` is submitted.

---

## 3. Google Business Profile (Huge Mumbai Local Boost! — 15 min)

Shows your store on **Google Maps** and local searches like *"beauty store near Mulund"* or *"facial kit shop in Mumbai"*.

1. Go to https://www.google.com/business/
2. Create/claim **Beauty Looks Mumbai** (category: *Cosmetics store* or *Beauty supply store*).
3. Add your exact Mumbai address/service area, phone/WhatsApp number, website URL (`https://beautylooksmumbai.in`), and opening hours.
4. Upload 5–10 real photos of products/packaging (builds massive trust!).
5. After every happy delivered order, WhatsApp customers a polite link asking for an **honest Google review**.

---

## 4. Google Analytics 4 / GA4 (Track Real ₹ Sales from Google — Ready!)

1. Go to https://analytics.google.com/ → create a free account & property.
2. Add a **Web stream** for `https://beautylooksmumbai.in`.
3. Copy your **Measurement ID** (looks like `G-XXXXXXXXXX`).
4. Add it to Vercel Environment Variables (and `.env.local`), then redeploy:
   ```env
   NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
   ```
   Product views, cart adds, checkout starts, and completed ₹ orders will automatically show up in GA4 Monetization reports!

---

## 5. Google Merchant Center (Free Shopping Tab Listings — Feed Ready!)

Your live product feed is ready at `/feeds/google-merchant.xml`:
1. Go to https://merchants.google.com/ → create a free account.
2. Verify & claim `https://beautylooksmumbai.in`.
3. Set up **Shipping** (India, free over ₹499, ₹49 below) and **Returns** (7 days unopened).
4. Add your product feed URL: `https://beautylooksmumbai.in/feeds/google-merchant.xml`.
5. Set it to auto-fetch daily. Turn on **Free product listings**.

---

## 6. Easy Monthly 15-Minute SEO Checkup

Once a month, open Google Search Console and check just **3 things**:

1. **Performance → Search results:** Which searches got **impressions** (seen) but few **clicks**? Improve that product's title/short description!
2. **Indexing → Pages:** Are there any unexpected errors (like 404 or redirect errors)? Fix broken links.
3. **Shopping / Enhancements:** Check that **Product snippets**, **Breadcrumbs**, **FAQ**, and **Review snippets** stay green.

> **Realistic Timeline:** Google SEO is a snowball, not a light switch. Technical fixes take **1–4 weeks** to show up in Search Console; strong Pan-India rankings for competitive keywords grow steadily over **3–6 months** of adding genuine products, real reviews, and helpful guides.
