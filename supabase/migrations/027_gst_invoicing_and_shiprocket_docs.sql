-- Migration: 027_gst_invoicing_and_shiprocket_docs.sql
-- Description:
--   1. Adds invoice_url to public.shipments (for Shiprocket invoice PDFs).
--   2. Adds GST seller fields (Trade Name only — no legal name or bank fields)
--      to public.site_settings and seeds default BEAUTY LOOKS values.
--   3. Adds optional per-product hsn_code and gst_rate overrides to public.products.
--   4. Adds invoice_number and invoice_date to public.orders.
--   5. Adds service-role-only public.invoice_sequences table and atomic
--      public.assign_invoice_number(UUID) RPC for GST Rule 46 FY numbering.

-- ============================================================================
-- 1. SHIPMENTS: store Shiprocket-generated invoice PDF URL
-- ============================================================================
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS invoice_url TEXT;

-- ============================================================================
-- 2. SITE_SETTINGS: GST seller details (Trade Name only; no legal name/bank)
-- ============================================================================
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS trade_name TEXT,
  ADD COLUMN IF NOT EXISTS gstin TEXT,
  ADD COLUMN IF NOT EXISTS seller_state TEXT NOT NULL DEFAULT 'Maharashtra',
  ADD COLUMN IF NOT EXISTS seller_state_code TEXT NOT NULL DEFAULT '27',
  ADD COLUMN IF NOT EXISTS default_hsn_code TEXT NOT NULL DEFAULT '3304',
  ADD COLUMN IF NOT EXISTS default_gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18
    CHECK (default_gst_rate >= 0 AND default_gst_rate <= 28);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_gstin_format_chk'
  ) THEN
    ALTER TABLE public.site_settings
      ADD CONSTRAINT site_settings_gstin_format_chk CHECK (
        gstin IS NULL
        OR btrim(gstin) = ''
        OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_state_code_chk'
  ) THEN
    ALTER TABLE public.site_settings
      ADD CONSTRAINT site_settings_state_code_chk CHECK (
        seller_state_code ~ '^[0-9]{2}$'
      );
  END IF;
END
$$;

-- Seed default GST details without clobbering any existing non-empty values
UPDATE public.site_settings
SET
  trade_name = COALESCE(NULLIF(btrim(trade_name), ''), 'BEAUTY LOOKS'),
  gstin = COALESCE(NULLIF(btrim(gstin), ''), '27AFXPT1740C1Z6'),
  business_address = COALESCE(
    NULLIF(btrim(business_address), ''),
    'Room No. 4, Girjabai Chawl, Nahur Village Road, Mulund (W), Mumbai, Maharashtra 400080'
  ),
  seller_state = COALESCE(NULLIF(btrim(seller_state), ''), 'Maharashtra'),
  seller_state_code = COALESCE(NULLIF(btrim(seller_state_code), ''), '27'),
  default_hsn_code = COALESCE(NULLIF(btrim(default_hsn_code), ''), '3304'),
  default_gst_rate = COALESCE(default_gst_rate, 18)
WHERE id = 'default';

-- ============================================================================
-- 3. PRODUCTS: optional per-product HSN code and GST rate overrides
-- ============================================================================
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS hsn_code TEXT,
  ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5, 2)
    CHECK (gst_rate IS NULL OR (gst_rate >= 0 AND gst_rate <= 28));

-- ============================================================================
-- 4. ORDERS: sequential FY invoice number and timestamp
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS invoice_number TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS invoice_date TIMESTAMPTZ;

-- ============================================================================
-- 5. INVOICE SEQUENCES (service-role / SECURITY DEFINER RPC only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.invoice_sequences (
  fy TEXT PRIMARY KEY CHECK (fy ~ '^[0-9]{2}-[0-9]{2}$'),
  last_number INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.invoice_sequences FROM PUBLIC, anon, authenticated;

-- Atomically assigns (or returns existing) sequential GST FY invoice number
-- Format: BL/YY-YY/0001 (13 chars, within GST Rule 46 16-char limit)
-- Indian Financial Year runs April 1 to March 31 in Asia/Kolkata (IST).
CREATE OR REPLACE FUNCTION public.assign_invoice_number(p_order_id UUID)
RETURNS TABLE (
  invoice_number TEXT,
  invoice_date TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_number TEXT;
  v_existing_date TIMESTAMPTZ;
  v_now_utc TIMESTAMPTZ := now();
  v_now_ist TIMESTAMP := timezone('Asia/Kolkata', v_now_utc);
  v_year INTEGER := EXTRACT(YEAR FROM v_now_ist)::INTEGER;
  v_month INTEGER := EXTRACT(MONTH FROM v_now_ist)::INTEGER;
  v_fy_start INTEGER;
  v_fy TEXT;
  v_next_num INTEGER;
  v_new_number TEXT;
BEGIN
  -- Lock target order row so concurrent requests cannot burn extra sequence numbers
  SELECT o.invoice_number, o.invoice_date
  INTO v_existing_number, v_existing_date
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id;
  END IF;

  IF v_existing_number IS NOT NULL THEN
    RETURN QUERY SELECT v_existing_number, v_existing_date;
    RETURN;
  END IF;

  IF v_month >= 4 THEN
    v_fy_start := v_year;
  ELSE
    v_fy_start := v_year - 1;
  END IF;

  v_fy := lpad((v_fy_start % 100)::TEXT, 2, '0')
    || '-'
    || lpad(((v_fy_start + 1) % 100)::TEXT, 2, '0');

  INSERT INTO public.invoice_sequences (fy, last_number, updated_at)
  VALUES (v_fy, 1, v_now_utc)
  ON CONFLICT (fy) DO UPDATE
  SET
    last_number = public.invoice_sequences.last_number + 1,
    updated_at = v_now_utc
  RETURNING last_number INTO v_next_num;

  v_new_number := 'BL/' || v_fy || '/' || lpad(v_next_num::TEXT, 4, '0');

  UPDATE public.orders
  SET
    invoice_number = v_new_number,
    invoice_date = v_now_utc
  WHERE id = p_order_id
    AND orders.invoice_number IS NULL;

  RETURN QUERY SELECT v_new_number, v_now_utc;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.assign_invoice_number(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_invoice_number(UUID) TO service_role;
