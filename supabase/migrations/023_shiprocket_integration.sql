-- Migration: 023_shiprocket_integration.sql
-- Description: Adds modular shipping tables for Shiprocket integration:
--   - public.shipping_settings (admin-only operational config & parcel defaults)
--   - public.shipping_provider_tokens (service-role-only cached bearer tokens for Vercel)
--   - public.shipments (linked to orders, unique idempotency & provider IDs)
--   - public.shipment_events (tracking & webhook event history with dedupe_key)
-- Existing orders columns (courier_name, tracking_number, tracking_url, shipped_at, delivered_at)
-- from 020_whatsapp_integration.sql are kept in sync from the application layer.

-- 1. Admin-only shipping operational settings (no credentials or tokens stored here)
CREATE TABLE IF NOT EXISTS public.shipping_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  provider TEXT NOT NULL DEFAULT 'shiprocket',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  dry_run_mode BOOLEAN NOT NULL DEFAULT false,
  pickup_location TEXT NOT NULL DEFAULT 'Primary',
  pickup_postcode TEXT,
  default_weight_kg NUMERIC(8, 3) NOT NULL DEFAULT 0.5 CHECK (default_weight_kg > 0),
  default_length_cm NUMERIC(8, 2) NOT NULL DEFAULT 15 CHECK (default_length_cm > 0),
  default_breadth_cm NUMERIC(8, 2) NOT NULL DEFAULT 10 CHECK (default_breadth_cm > 0),
  default_height_cm NUMERIC(8, 2) NOT NULL DEFAULT 8 CHECK (default_height_cm > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.shipping_settings (id) VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.shipping_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage shipping_settings" ON public.shipping_settings;
CREATE POLICY "Admins manage shipping_settings"
  ON public.shipping_settings FOR ALL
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

REVOKE ALL ON public.shipping_settings FROM anon;

-- 2. Service-role-only cached provider auth tokens (persists 10-day Shiprocket token on Vercel)
CREATE TABLE IF NOT EXISTS public.shipping_provider_tokens (
  provider TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.shipping_provider_tokens ENABLE ROW LEVEL SECURITY;

-- Explicitly block anon and authenticated roles; only service_role (backend) accesses tokens.
REVOKE ALL ON public.shipping_provider_tokens FROM anon, authenticated;

-- 3. Shipments table (source of truth for shipping/fulfilment lifecycle)
CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'shiprocket',
  channel_order_id TEXT NOT NULL UNIQUE,
  shiprocket_order_id BIGINT UNIQUE,
  shiprocket_shipment_id BIGINT UNIQUE,
  awb_code TEXT UNIQUE,
  courier_name TEXT,
  courier_id INTEGER,
  tracking_url TEXT,
  shipment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    shipment_status IN (
      'Pending',
      'Created',
      'AWB Generated',
      'Pickup Scheduled',
      'Picked Up',
      'In Transit',
      'Out for Delivery',
      'Delivered',
      'RTO Initiated',
      'RTO Delivered',
      'Cancelled',
      'Exception'
    )
  ),
  pickup_status TEXT,
  pickup_scheduled_date TEXT,
  label_url TEXT,
  manifest_url TEXT,
  weight_kg NUMERIC(8, 3) NOT NULL DEFAULT 0.5 CHECK (weight_kg > 0),
  length_cm NUMERIC(8, 2) NOT NULL DEFAULT 15 CHECK (length_cm > 0),
  breadth_cm NUMERIC(8, 2) NOT NULL DEFAULT 10 CHECK (breadth_cm > 0),
  height_cm NUMERIC(8, 2) NOT NULL DEFAULT 8 CHECK (height_cm > 0),
  is_cod BOOLEAN NOT NULL DEFAULT false,
  cod_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (cod_amount >= 0),
  is_dry_run BOOLEAN NOT NULL DEFAULT false,
  last_error TEXT,
  raw_create_response JSONB,
  raw_awb_response JSONB,
  raw_pickup_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  delivered_at TIMESTAMPTZ
);

-- Prevent multiple non-cancelled shipments for the same order (idempotency guard)
CREATE UNIQUE INDEX IF NOT EXISTS idx_shipments_active_order
  ON public.shipments (order_id)
  WHERE shipment_status <> 'Cancelled';

CREATE INDEX IF NOT EXISTS idx_shipments_order_id
  ON public.shipments (order_id);

CREATE INDEX IF NOT EXISTS idx_shipments_status
  ON public.shipments (shipment_status);

CREATE INDEX IF NOT EXISTS idx_shipments_created_at
  ON public.shipments (created_at DESC);

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own shipments" ON public.shipments;
CREATE POLICY "Users can view own shipments"
  ON public.shipments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = shipments.order_id AND o.user_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND p.role = 'admin'
    )
  );

REVOKE ALL ON public.shipments FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shipments FROM authenticated;

-- 4. Shipment tracking & webhook event history
CREATE TABLE IF NOT EXISTS public.shipment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'api' CHECK (source IN ('api', 'webhook', 'admin', 'tracking_sync')),
  status TEXT NOT NULL,
  provider_status TEXT,
  status_description TEXT,
  location TEXT,
  event_timestamp TIMESTAMPTZ,
  dedupe_key TEXT UNIQUE,
  raw_event JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_shipment_events_shipment_id_ts
  ON public.shipment_events (shipment_id, event_timestamp DESC, created_at DESC);

ALTER TABLE public.shipment_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own shipment_events" ON public.shipment_events;
CREATE POLICY "Users can view own shipment_events"
  ON public.shipment_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.shipments s
      JOIN public.orders o ON o.id = s.order_id
      WHERE s.id = shipment_events.shipment_id AND o.user_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND p.role = 'admin'
    )
  );

REVOKE ALL ON public.shipment_events FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shipment_events FROM authenticated;
