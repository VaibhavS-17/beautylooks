-- ==============================================================================
-- Migration 025: SEO Optimization Fields (Phase 3)
-- Adds optional SEO overrides, structured product identifiers (SKU/GTIN),
-- per-image alt text, richer formulation fields, and brand/store social fields.
-- All columns are nullable or have safe defaults so smart auto-fallbacks keep
-- working seamlessly when fields are left blank.
-- ==============================================================================

-- 1. Products: SEO overrides, SKU/GTIN barcodes, image alt texts, formulation info
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS meta_title TEXT,
  ADD COLUMN IF NOT EXISTS meta_description TEXT,
  ADD COLUMN IF NOT EXISTS sku TEXT,
  ADD COLUMN IF NOT EXISTS gtin TEXT,
  ADD COLUMN IF NOT EXISTS image_alts JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ingredients TEXT,
  ADD COLUMN IF NOT EXISTS how_to_use TEXT,
  ADD COLUMN IF NOT EXISTS benefits TEXT;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_gtin_format;
ALTER TABLE public.products
  ADD CONSTRAINT products_gtin_format
  CHECK (gtin IS NULL OR gtin ~ '^[0-9]{8,14}$');

CREATE INDEX IF NOT EXISTS idx_products_sku_not_null
  ON public.products (sku)
  WHERE sku IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_gtin_not_null
  ON public.products (gtin)
  WHERE gtin IS NOT NULL;

COMMENT ON COLUMN public.products.meta_title IS 'Optional custom Google title (50-60 chars). Falls back to product name + price.';
COMMENT ON COLUMN public.products.meta_description IS 'Optional custom Google meta description (140-155 chars).';
COMMENT ON COLUMN public.products.sku IS 'Internal SKU code for Google Shopping / inventory tracking.';
COMMENT ON COLUMN public.products.gtin IS 'Numeric barcode (EAN-8, UPC-12, EAN-13, GTIN-14) for Google Merchant Center.';
COMMENT ON COLUMN public.products.image_alts IS 'Optional JSON array of alt text strings aligned with images[].';

-- 2. Categories: SEO overrides, editorial intro, and category FAQs
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS meta_title TEXT,
  ADD COLUMN IF NOT EXISTS meta_description TEXT,
  ADD COLUMN IF NOT EXISTS seo_intro TEXT,
  ADD COLUMN IF NOT EXISTS faqs JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.categories.seo_intro IS 'Optional longer intro paragraph shown on /categories/[slug].';
COMMENT ON COLUMN public.categories.faqs IS 'Optional JSON array of {question, answer} rendered visibly and as FAQPage schema.';

-- 3. Brands: SEO overrides, brand story description, and brand FAQs
ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS meta_title TEXT,
  ADD COLUMN IF NOT EXISTS meta_description TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS faqs JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.brands.description IS 'Optional brand overview shown on /brands/[slug].';

-- 4. Blog Posts: SEO overrides, focus keyword, and linked category slug
ALTER TABLE public.blog_posts
  ADD COLUMN IF NOT EXISTS meta_title TEXT,
  ADD COLUMN IF NOT EXISTS meta_description TEXT,
  ADD COLUMN IF NOT EXISTS primary_keyword TEXT,
  ADD COLUMN IF NOT EXISTS related_category_slug TEXT;

COMMENT ON COLUMN public.blog_posts.related_category_slug IS 'Optional category slug used to prioritize matching related products inside the blog post.';

-- 5. Site Settings: optional social profiles & business contact for Organization schema
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS social_instagram TEXT,
  ADD COLUMN IF NOT EXISTS social_facebook TEXT,
  ADD COLUMN IF NOT EXISTS social_youtube TEXT,
  ADD COLUMN IF NOT EXISTS business_address TEXT,
  ADD COLUMN IF NOT EXISTS business_phone TEXT;
