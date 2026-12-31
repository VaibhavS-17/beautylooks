-- Migration: 026_security_hardening.sql
-- Description: Comprehensive security hardening migration fixing all RLS,
-- privilege-escalation, discount TOCTOU, stock-reservation, and storage bucket gaps.

-- ============================================================================
-- 1. Helper: non-recursive SECURITY DEFINER admin check
-- Prevents infinite recursion when RLS policies on public.profiles check admin role.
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

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- ============================================================================
-- 2. FINDING #1: Lock down public.orders & public.order_items writes
-- All customer/guest order creation and status transitions run server-side via
-- createAdminClient() (service_role), which bypasses RLS automatically.
-- ============================================================================
DROP POLICY IF EXISTS "Allow users and admins to insert orders" ON public.orders;
DROP POLICY IF EXISTS "Allow users and admins to update orders" ON public.orders;
DROP POLICY IF EXISTS "Allow users to place own orders" ON public.orders;
DROP POLICY IF EXISTS "Allow users to update own orders" ON public.orders;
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
DROP POLICY IF EXISTS "Allow users to insert own order items" ON public.order_items;
DROP POLICY IF EXISTS "Only admins can insert order items" ON public.order_items;

CREATE POLICY "Only admins can insert order items"
ON public.order_items FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

-- ============================================================================
-- 3. FINDING #2: Restrict public.profiles SELECT (stop public PII scraping)
-- & block self-assigned admin role on INSERT.
-- Public product reviews read display name & avatar server-side via admin client.
-- ============================================================================
DROP POLICY IF EXISTS "Allow users to read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow public read access to profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile or admin" ON public.profiles;

CREATE POLICY "Users read own profile or admin"
ON public.profiles FOR SELECT
TO authenticated
USING (id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "Allow users to insert own profile" ON public.profiles;
CREATE POLICY "Allow users to insert own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (id = (SELECT auth.uid()) AND role = 'customer');

DROP POLICY IF EXISTS "Allow users to update own profile" ON public.profiles;
CREATE POLICY "Allow users to update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = (SELECT auth.uid()) OR public.is_admin())
WITH CHECK (
  (id = (SELECT auth.uid()) AND role = (SELECT p.role FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
  OR public.is_admin()
);

-- Also harden prevent_role_escalation() trigger with auth.role() guard for service_role
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
       AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: You cannot change your role.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_role_escalation() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 4. FINDING #4: Clean up stale restock_notifications policies from migration 006
-- and remove broken auth.users subquery from migration 019.
-- ============================================================================
DROP POLICY IF EXISTS "Anyone can subscribe for restock notifications" ON public.restock_notifications;
DROP POLICY IF EXISTS "Users can read own subscriptions" ON public.restock_notifications;
DROP POLICY IF EXISTS "Service role can update notification status" ON public.restock_notifications;
DROP POLICY IF EXISTS "Users can view their own notification requests" ON public.restock_notifications;
DROP POLICY IF EXISTS "Admins can manage restock notifications" ON public.restock_notifications;
DROP POLICY IF EXISTS "Allow admins and users to view restock notifications" ON public.restock_notifications;
DROP POLICY IF EXISTS "Admins view restock notifications" ON public.restock_notifications;

CREATE POLICY "Admins view restock notifications"
ON public.restock_notifications FOR SELECT
TO authenticated
USING (public.is_admin());

-- ============================================================================
-- 5. FINDING #11: Atomic discount code consumption RPC (service_role only)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.consume_discount_code(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.discount_codes
  SET usage_count = COALESCE(usage_count, 0) + 1
  WHERE code = upper(trim(p_code))
    AND is_active = true
    AND (valid_until IS NULL OR valid_until >= now())
    AND (usage_limit IS NULL OR COALESCE(usage_count, 0) < usage_limit);
  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_discount_code(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_discount_code(TEXT) TO service_role;

-- ============================================================================
-- 6. FINDING #13: Aggregate duplicate product_ids in atomic_reserve_stock
-- ============================================================================
CREATE OR REPLACE FUNCTION public.atomic_reserve_stock(items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  item RECORD;
  product_stock INT;
  failed_items JSONB := '[]'::jsonb;
BEGIN
  -- Lock and check aggregated quantities ordered by product_id to prevent deadlocks
  FOR item IN (
    SELECT product_id, SUM(quantity)::INT AS quantity
    FROM jsonb_to_recordset(items) AS x(product_id UUID, quantity INT)
    WHERE quantity > 0
    GROUP BY product_id
    ORDER BY product_id
  )
  LOOP
    SELECT stock_quantity INTO product_stock
    FROM public.products
    WHERE id = item.product_id
    FOR UPDATE;

    IF NOT FOUND OR product_stock < item.quantity THEN
      failed_items := failed_items || jsonb_build_object(
        'product_id', item.product_id,
        'available', COALESCE(product_stock, 0)
      );
    END IF;
  END LOOP;

  IF jsonb_array_length(failed_items) > 0 THEN
    RETURN jsonb_build_object('success', false, 'failed_items', failed_items);
  END IF;

  FOR item IN (
    SELECT product_id, SUM(quantity)::INT AS quantity
    FROM jsonb_to_recordset(items) AS x(product_id UUID, quantity INT)
    WHERE quantity > 0
    GROUP BY product_id
  )
  LOOP
    UPDATE public.products
    SET stock_quantity = stock_quantity - item.quantity
    WHERE id = item.product_id;
  END LOOP;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.atomic_reserve_stock(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atomic_reserve_stock(JSONB) TO service_role;

-- ============================================================================
-- 7. FINDING #17: Enforce MIME allowlist & 50MB cap on 'media' storage bucket
-- ============================================================================
UPDATE storage.buckets
SET
  file_size_limit = 52428800,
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
USING (bucket_id = 'media' AND public.is_admin())
WITH CHECK (
  bucket_id = 'media'
  AND public.is_admin()
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'webm')
);
