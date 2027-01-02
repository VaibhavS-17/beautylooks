import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import DashboardTab from './tabs/DashboardTab';

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const userSupabase = await createClient();
  const {
    data: { user },
  } = await userSupabase.auth.getUser();
  if (!user) {
    redirect('/login?redirect=/admin');
  }
  const { data: profile } = await userSupabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profile?.role !== 'admin') {
    redirect('/account');
  }

  const resolvedSearchParams = await searchParams;
  const tab = resolvedSearchParams?.tab;
  if (tab && tab !== 'dashboard') {
    redirect(`/admin/${tab}`);
  }

  const supabase = createAdminClient();

  // Fetch combined dashboard stats RPC (with fallback) + actionable attention counts in parallel
  const [
    rpcResult,
    { count: ordersToShipCount },
    { count: paymentCheckCount },
    { count: unreadMessagesCount },
    { count: lowStockTotalCount },
    { data: lowStockData },
    { data: recentOrdersData },
  ] = await Promise.all([
    supabase.rpc('get_admin_dashboard_stats'),
    supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'confirmed'),
    supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'payment_verifying'),
    supabase.from('contact_messages').select('*', { count: 'exact', head: true }).eq('status', 'unread'),
    supabase.from('products').select('*', { count: 'exact', head: true }).lt('stock_quantity', 5),
    supabase
      .from('products')
      .select('id, name, stock_quantity')
      .lt('stock_quantity', 5)
      .order('stock_quantity', { ascending: true })
      .limit(12),
    supabase
      .from('orders')
      .select(`
        id,
        total_amount,
        status,
        created_at,
        failed_at,
        shipping_address,
        profiles (
          full_name,
          phone
        )
      `)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  let stats = {
    totalProducts: 0,
    totalOrders: 0,
    grossRevenue: 0,
    activeCustomers: 0,
  };
  let salesData: Array<{ name: string; date?: string; sales: number; ordersCount?: number }> = [];
  let topProducts: Array<{ id: string; name: string; quantity: number; revenue: number }> = [];

  if (!rpcResult.error && rpcResult.data) {
    const rpcStats = rpcResult.data;
    stats = {
      totalProducts: Number(rpcStats.totalProducts || 0),
      totalOrders: Number(rpcStats.totalOrders || 0),
      grossRevenue: Number(rpcStats.grossRevenue || 0),
      activeCustomers: Number(rpcStats.activeCustomers || 0),
    };
    salesData = rpcStats.salesData || [];
    topProducts = rpcStats.topProducts || [];
  } else {
    const [
      { count: totalProducts },
      { count: totalOrders },
      { count: activeCustomers },
      { data: revenueData },
      { data: topItemsData },
    ] = await Promise.all([
      supabase.from('products').select('*', { count: 'exact', head: true }),
      supabase.from('orders').select('*', { count: 'exact', head: true }),
      supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'customer'),
      supabase
        .from('orders')
        .select('id, total_amount, created_at')
        .in('status', ['confirmed', 'shipped', 'delivered']),
      supabase
        .from('order_items')
        .select('product_id, quantity, unit_price, orders!inner(status), products(name)')
        .in('orders.status', ['confirmed', 'shipped', 'delivered']),
    ]);

    const paidOrders = revenueData || [];
    const grossRevenue = paidOrders.reduce((sum, item) => sum + Number(item.total_amount), 0);

    // Build last 7 days revenue series in Asia/Kolkata timezone
    const istDateKey = (date: Date) =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    const istDayLabel = (date: Date) =>
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
      }).format(date);

    const bucketMap = new Map<string, { name: string; date: string; sales: number; ordersCount: number }>();
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = istDateKey(d);
      bucketMap.set(key, { name: istDayLabel(d), date: key, sales: 0, ordersCount: 0 });
    }
    for (const ord of paidOrders) {
      const key = istDateKey(new Date(ord.created_at));
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.sales += Number(ord.total_amount);
        bucket.ordersCount += 1;
      }
    }
    salesData = Array.from(bucketMap.values());

    // Aggregate top selling products
    const productAgg = new Map<string, { id: string; name: string; quantity: number; revenue: number }>();
    for (const row of (topItemsData || []) as any[]) {
      const pid = row.product_id || row.products?.name || 'unknown';
      const existing = productAgg.get(pid) || {
        id: String(pid),
        name: row.products?.name || 'Product',
        quantity: 0,
        revenue: 0,
      };
      const qty = Number(row.quantity) || 0;
      existing.quantity += qty;
      existing.revenue += qty * (Number(row.unit_price) || 0);
      productAgg.set(pid, existing);
    }
    topProducts = Array.from(productAgg.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    stats = {
      totalProducts: totalProducts || 0,
      totalOrders: totalOrders || 0,
      grossRevenue: grossRevenue || 0,
      activeCustomers: activeCustomers || 0,
    };
  }

  const mappedLowStock = (lowStockData || []).map((p: { id: string; name: string; stock_quantity: number }) => ({
    id: p.id,
    name: p.name,
    stockQuantity: p.stock_quantity,
  }));

  const mappedOrders = (recentOrdersData || []).map((ord: any) => ({
    id: ord.id,
    customerName: ord.profiles?.full_name || ord.shipping_address?.fullName || ord.shipping_address?.full_name || 'Guest customer',
    customerEmail: ord.profiles?.phone
      ? `+91 ${ord.profiles.phone}`
      : ord.shipping_address?.phone
        ? `+91 ${String(ord.shipping_address.phone).replace(/^\+?91\s*/, '')}`
        : 'Registered customer',
    amount: Number(ord.total_amount),
    status: ord.status,
    date: new Date(ord.created_at).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }),
    failedAt: ord.failed_at
      ? new Date(ord.failed_at).toLocaleString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : null,
  }));

  return (
    <DashboardTab
      stats={stats}
      attention={{
        ordersToShip: ordersToShipCount || 0,
        paymentChecks: paymentCheckCount || 0,
        unreadMessages: unreadMessagesCount || 0,
        lowStock: lowStockTotalCount || 0,
      }}
      orders={mappedOrders}
      products={mappedLowStock}
      salesData={salesData}
      topProducts={topProducts}
    />
  );
}
