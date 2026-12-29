-- Migration: 020_whatsapp_integration.sql
-- Description: Adds WhatsApp Cloud API settings, message logs with idempotency,
-- order tracking metadata, restock opt-in fields, and abandoned cart tracking fields.

-- 1. Public click-to-chat support number on site_settings (safe for public read)
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS whatsapp_support_number TEXT DEFAULT '918879655807';

-- 2. Dedicated admin-only WhatsApp operational settings (keeps alert numbers private)
CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  dry_run_mode BOOLEAN NOT NULL DEFAULT false,
  api_sender_number TEXT,
  admin_alert_numbers TEXT[] NOT NULL DEFAULT '{}',
  abandoned_cart_delay_minutes INT NOT NULL DEFAULT 60 CHECK (abandoned_cart_delay_minutes >= 15),
  notify_order_confirmed BOOLEAN NOT NULL DEFAULT true,
  notify_order_shipped BOOLEAN NOT NULL DEFAULT true,
  notify_order_delivered BOOLEAN NOT NULL DEFAULT true,
  notify_order_cancelled BOOLEAN NOT NULL DEFAULT true,
  notify_payment_failed BOOLEAN NOT NULL DEFAULT true,
  notify_restock_alert BOOLEAN NOT NULL DEFAULT true,
  notify_abandoned_cart BOOLEAN NOT NULL DEFAULT true,
  notify_admin_new_order BOOLEAN NOT NULL DEFAULT true,
  notify_admin_new_contact BOOLEAN NOT NULL DEFAULT true,
  template_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.whatsapp_settings (id) VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage whatsapp_settings" ON public.whatsapp_settings;
CREATE POLICY "Admins manage whatsapp_settings"
  ON public.whatsapp_settings FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (select auth.uid()) AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (select auth.uid()) AND role = 'admin'
    )
  );

REVOKE ALL ON public.whatsapp_settings FROM anon;

-- 3. Order shipping/tracking metadata
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_name TEXT,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT,
  ADD COLUMN IF NOT EXISTS tracking_url TEXT,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

-- 4. Restock notifications optional WhatsApp opt-in
ALTER TABLE public.restock_notifications
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_status TEXT NOT NULL DEFAULT 'not_requested';

ALTER TABLE public.restock_notifications
  DROP CONSTRAINT IF EXISTS restock_notifications_whatsapp_status_check;

ALTER TABLE public.restock_notifications
  ADD CONSTRAINT restock_notifications_whatsapp_status_check
  CHECK (whatsapp_status IN ('not_requested', 'pending', 'sent', 'failed', 'skipped'));

CREATE INDEX IF NOT EXISTS idx_restock_notifications_pending_wa
  ON public.restock_notifications (product_id)
  WHERE status IN ('pending', 'sent') AND whatsapp_opt_in = true AND whatsapp_status = 'pending';

-- 5. Abandoned cart leads WhatsApp opt-in, reminder tracking & conversion
ALTER TABLE public.abandoned_cart_leads
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_status TEXT NOT NULL DEFAULT 'not_requested',
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovered_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

ALTER TABLE public.abandoned_cart_leads
  DROP CONSTRAINT IF EXISTS abandoned_cart_leads_whatsapp_status_check;

ALTER TABLE public.abandoned_cart_leads
  ADD CONSTRAINT abandoned_cart_leads_whatsapp_status_check
  CHECK (whatsapp_status IN ('not_requested', 'pending', 'sent', 'failed', 'skipped'));

ALTER TABLE public.abandoned_cart_leads
  DROP CONSTRAINT IF EXISTS abandoned_cart_leads_status_check;

ALTER TABLE public.abandoned_cart_leads
  ADD CONSTRAINT abandoned_cart_leads_status_check
  CHECK (status IN ('pending', 'email_sent', 'whatsapp_sent', 'recovered', 'failed'));

CREATE INDEX IF NOT EXISTS idx_abandoned_cart_leads_pending_wa
  ON public.abandoned_cart_leads (created_at)
  WHERE status = 'pending' AND whatsapp_opt_in = true AND whatsapp_status = 'pending';

-- 6. WhatsApp message logs with unique idempotency key & delivery tracking
CREATE TABLE IF NOT EXISTS public.whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE,
  event_type TEXT NOT NULL,
  template_name TEXT,
  recipient_phone TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  meta_message_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('dry_run', 'skipped', 'queued', 'sent', 'delivered', 'read', 'failed')),
  error_code TEXT,
  error_message TEXT,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES public.abandoned_cart_leads(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  contact_message_id UUID REFERENCES public.contact_messages(id) ON DELETE SET NULL,
  triggered_by TEXT NOT NULL DEFAULT 'system' CHECK (triggered_by IN ('system', 'cron', 'admin')),
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_created_at
  ON public.whatsapp_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_meta_message_id
  ON public.whatsapp_logs (meta_message_id)
  WHERE meta_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_order_id
  ON public.whatsapp_logs (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_status
  ON public.whatsapp_logs (status);

ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view whatsapp_logs" ON public.whatsapp_logs;
CREATE POLICY "Admins can view whatsapp_logs"
  ON public.whatsapp_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (select auth.uid()) AND role = 'admin'
    )
  );

REVOKE ALL ON public.whatsapp_logs FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.whatsapp_logs FROM authenticated;
