-- Migration: 021_whatsapp_fk_indexes.sql
-- Description: Adds partial covering indexes for WhatsApp foreign keys flagged by Supabase advisors.

CREATE INDEX IF NOT EXISTS idx_abandoned_cart_leads_recovered_order_id
  ON public.abandoned_cart_leads (recovered_order_id)
  WHERE recovered_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_contact_message_id
  ON public.whatsapp_logs (contact_message_id)
  WHERE contact_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_lead_id
  ON public.whatsapp_logs (lead_id)
  WHERE lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_product_id
  ON public.whatsapp_logs (product_id)
  WHERE product_id IS NOT NULL;
