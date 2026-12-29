-- Migration: 024_self_fulfil_pincodes.sql
-- Description: Adds exact pincode allowlist and ETA text to public.shipping_settings
-- so Mumbai orders matching self_fulfil_pincodes are self-fulfilled by Beauty Looks
-- while orders outside the allowlist use Shiprocket.

ALTER TABLE public.shipping_settings
  ADD COLUMN IF NOT EXISTS self_fulfil_pincodes TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS self_fulfil_eta TEXT NOT NULL DEFAULT '1-2 business days';
