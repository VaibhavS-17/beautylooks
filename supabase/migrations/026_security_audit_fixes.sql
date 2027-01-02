-- Migration: 026_security_audit_fixes.sql
-- Description: Reconciled idempotent snapshot matching live Supabase migrations:
--   - 20261231195719_security_hardening
--   - 20261231195800_revoke_anon_is_admin
--   - 20261231200547_security_audit_rpcs
--   - drop_unused_consume_discount_code
--
-- Safe to run on either a fresh DB (after 025_seo_fields.sql) or an already-hardened DB.

-- ============================================================================
-- 0. SECURITY DEFINER HELPER: public.is_admin()
-- Prevents infinite recursion when checking admin role inside profiles RLS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- ============================================================================
-- 1. PROFILES RLS + ROLE ESCALATION TRIGGER
-- ============================================================================
DROP POLICY IF EXISTS "Allow users to read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow users and admins to read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile or admin" ON public.profiles;
DROP POLICY IF EXISTS "Allow users to insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow users to update own profile" ON public.profiles;

CREATE POLICY "Users read own profile or admin"
ON public.profiles FOR SELECT
TO authenticated
USING (
  id = (SELECT auth.uid())
  OR public.is_admin()
);

CREATE POLICY "Allow users to insert own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (
  id = (SELECT auth.uid())
  AND role = 'customer'::user_role_enum
);

CREATE POLICY "Allow users to update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (
  id = (SELECT auth.uid())
  OR public.is_admin()
)
WITH CHECK (
  (
    id = (SELECT auth.uid())
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = (SELECT auth.uid()))
  )
  OR public.is_admin()
);

CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS DISTINCT FROM 'customer' AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: You cannot assign an elevated role.';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: You cannot change your role.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_role_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_prevent_role_escalation ON public.profiles;
CREATE TRIGGER tr_prevent_role_escalation
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_role_escalation();

-- Public-safe RPC returning ONLY non-PII author display info for a specific product's reviews
CREATE OR REPLACE FUNCTION public.get_product_review_authors(p_product_id UUID)
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  avatar_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT DISTINCT p.id AS user_id, p.full_name, p.avatar_url
  FROM public.reviews r
  JOIN public.profiles p ON p.id = r.user_id
  WHERE r.product_id = p_product_id;
$$;

REVOKE EXECUTE ON FUNCTION public.get_product_review_authors(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_product_review_authors(UUID) TO anon, authenticated, service_role;

-- ============================================================================
-- 2. ORDERS & ORDER_ITEMS: RESTRICT INSERT/UPDATE TO ADMINS ONLY
-- ============================================================================
DROP POLICY IF EXISTS "Allow users and admins to insert orders" ON public.orders;
DROP POLICY IF EXISTS "Allow users and admins to update orders" ON public.orders;
DROP POLICY IF EXISTS "Allow admins to insert orders" ON public.orders;
DROP POLICY IF EXISTS "Allow admins to update orders" ON public.orders;
DROP POLICY IF EXISTS "Only admins can insert orders" ON public.orders;
DROP POLICY IF EXISTS "Only admins can update orders" ON public.orders;

CREATE POLICY "Only admins can insert orders"
ON public.orders FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY "Only admins can update orders"
ON public.orders FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Allow users and admins to insert order items" ON public.order_items;
DROP POLICY IF EXISTS "Allow admins to insert order items" ON public.order_items;
DROP POLICY IF EXISTS "Only admins can insert order items" ON public.order_items;

CREATE POLICY "Only admins can insert order items"
ON public.order_items FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

-- ============================================================================
-- 3. RESTOCK NOTIFICATIONS: RESTRICT SELECT TO ADMINS (NO auth.users LOOKUP)
-- ============================================================================
DROP POLICY IF EXISTS "Allow admins and users to view restock notifications" ON public.restock_notifications;
DROP POLICY IF EXISTS "Admins view restock notifications" ON public.restock_notifications;

CREATE POLICY "Admins view restock notifications"
ON public.restock_notifications FOR SELECT
TO authenticated
USING (public.is_admin());

-- ============================================================================
-- 4. STORAGE BUCKET & OBJECTS HARDENING (media)
-- ============================================================================
UPDATE storage.buckets
SET
  file_size_limit = 52428800, -- 50 MB
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'video/mp4',
    'video/webm'
  ]
WHERE id = 'media';

DROP POLICY IF EXISTS "Allow admin insert access to media" ON storage.objects;
CREATE POLICY "Allow admin insert access to media"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'media'
  AND public.is_admin()
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'webm')
);

DROP POLICY IF EXISTS "Allow admin update access to media" ON storage.objects;
CREATE POLICY "Allow admin update access to media"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'media'
  AND public.is_admin()
)
WITH CHECK (
  bucket_id = 'media'
  AND public.is_admin()
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'webm')
);

DROP POLICY IF EXISTS "Allow admin delete access to media" ON storage.objects;
CREATE POLICY "Allow admin delete access to media"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'media'
  AND public.is_admin()
);

-- ============================================================================
-- 5. ATOMIC DISCOUNT USAGE INCREMENT RPC & UNUSED DUPLICATE CLEANUP
-- ============================================================================
CREATE OR REPLACE FUNCTION public.increment_discount_usage(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  UPDATE public.discount_codes
  SET usage_count = COALESCE(usage_count, 0) + 1
  WHERE upper(code) = upper(p_code)
    AND is_active = true
    AND (usage_limit IS NULL OR COALESCE(usage_count, 0) < usage_limit)
    AND (valid_until IS NULL OR valid_until >= now());
  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_discount_usage(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_discount_usage(TEXT) TO service_role;

DROP FUNCTION IF EXISTS public.consume_discount_code(text);
