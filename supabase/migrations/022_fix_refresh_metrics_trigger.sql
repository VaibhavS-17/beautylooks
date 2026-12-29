-- Migration: 022_fix_refresh_metrics_trigger.sql
-- Description: Mark refresh_admin_daily_metrics() as SECURITY DEFINER so the
-- AFTER INSERT / UPDATE trigger on public.orders can refresh public.admin_daily_metrics
-- regardless of which authenticated role performs the write. Direct RPC execution
-- remains revoked from PUBLIC, anon, and authenticated.

CREATE OR REPLACE FUNCTION public.refresh_admin_daily_metrics()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.admin_daily_metrics;
    RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.refresh_admin_daily_metrics() FROM PUBLIC, anon, authenticated;
