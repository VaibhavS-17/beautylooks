-- ============================================
-- Migration: 028_email_preferences.sql
-- Description: Adds global per-email notification & promotional preferences,
-- newsletter subscription tracking, and 'unsubscribed' restock status.
-- ============================================

-- 1. Allow 'unsubscribed' status on restock_notifications
-- (Handles both enum-based local schemas and CHECK-constraint live schemas)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'notification_status_enum'
  ) THEN
    ALTER TYPE public.notification_status_enum ADD VALUE IF NOT EXISTS 'unsubscribed';
  ELSE
    ALTER TABLE public.restock_notifications
      DROP CONSTRAINT IF EXISTS restock_notifications_status_check;

    ALTER TABLE public.restock_notifications
      ADD CONSTRAINT restock_notifications_status_check
      CHECK (status = ANY (ARRAY['pending'::text, 'notified'::text, 'sent'::text, 'unsubscribed'::text]));
  END IF;
END $$;

-- 2. Global email preferences keyed by normalized lowercase email
CREATE TABLE IF NOT EXISTS public.email_preferences (
  email TEXT PRIMARY KEY CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  promotional_opt_in BOOLEAN NOT NULL DEFAULT true,
  restock_opt_in BOOLEAN NOT NULL DEFAULT true,
  newsletter_subscribed_at TIMESTAMPTZ,
  unsubscribed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 3. Helpful partial indexes
CREATE INDEX IF NOT EXISTS idx_email_preferences_user_id
  ON public.email_preferences (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_preferences_promo_subscribers
  ON public.email_preferences (newsletter_subscribed_at DESC)
  WHERE promotional_opt_in = true AND newsletter_subscribed_at IS NOT NULL;

-- 4. Row Level Security
ALTER TABLE public.email_preferences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.email_preferences FROM anon;

DROP POLICY IF EXISTS "Users can view own email preferences" ON public.email_preferences;
CREATE POLICY "Users can view own email preferences"
  ON public.email_preferences FOR SELECT
  TO authenticated
  USING (
    email = lower((select auth.jwt() ->> 'email'))
    OR (user_id IS NOT NULL AND user_id = (select auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (select auth.uid()) AND role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Users can insert own email preferences" ON public.email_preferences;
CREATE POLICY "Users can insert own email preferences"
  ON public.email_preferences FOR INSERT
  TO authenticated
  WITH CHECK (
    email = lower((select auth.jwt() ->> 'email'))
  );

DROP POLICY IF EXISTS "Users can update own email preferences" ON public.email_preferences;
CREATE POLICY "Users can update own email preferences"
  ON public.email_preferences FOR UPDATE
  TO authenticated
  USING (
    email = lower((select auth.jwt() ->> 'email'))
    OR (user_id IS NOT NULL AND user_id = (select auth.uid()))
  )
  WITH CHECK (
    email = lower((select auth.jwt() ->> 'email'))
  );
