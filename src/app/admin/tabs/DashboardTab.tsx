'use client';

import React from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  ShoppingBag,
  Package,
  Users,
  ChevronRight,
  AlertTriangle,
  Mail,
  Clock,
  CheckCircle2,
  Truck,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatPrice } from '@/lib/data';
import {
  AdminCard,
  AdminPageHeader,
  OrderStatusBadge,
  AdminEmptyState,
} from '@/components/admin/ui';

interface AdminOrder {
  id: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  status: 'pending' | 'payment_verifying' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'failed';
  date: string;
  failedAt?: string | null;
}

interface DashboardTabProps {
  stats: {
    totalProducts: number;
    totalOrders: number;
    grossRevenue: number;
    activeCustomers: number;
  };
  attention?: {
    ordersToShip: number;
    paymentChecks: number;
    unreadMessages: number;
    lowStock: number;
  };
  orders: AdminOrder[];
  products?: Array<{ id: string; name: string; stockQuantity: number }>;
  salesData?: Array<{ name: string; date?: string; sales: number; ordersCount?: number }>;
  topProducts?: Array<{ id: string; name: string; quantity: number; revenue: number }>;
}

export default function DashboardTab({
  stats,
  attention = { ordersToShip: 0, paymentChecks: 0, unreadMessages: 0, lowStock: 0 },
  orders,
  products = [],
  salesData = [],
  topProducts = [],
}: DashboardTabProps) {
  const chartSalesData =
    salesData.length > 0
      ? salesData
      : [
          { name: 'Mon', sales: 0 },
          { name: 'Tue', sales: 0 },
          { name: 'Wed', sales: 0 },
          { name: 'Thu', sales: 0 },
          { name: 'Fri', sales: 0 },
          { name: 'Sat', sales: 0 },
          { name: 'Sun', sales: 0 },
        ];

  const attentionItems = [
    {
      label: 'Orders to ship',
      count: attention.ordersToShip,
      href: '/admin/orders?status=to-ship',
      icon: Truck,
      tone: 'bg-[#F5EFE6] text-[#785B38]',
      hint: 'Ready for packing',
    },
    ...(attention.paymentChecks > 0
      ? [
          {
            label: 'Payments to check',
            count: attention.paymentChecks,
            href: '/admin/orders?status=payment_verifying',
            icon: Clock,
            tone: 'bg-amber-50 text-amber-800',
            hint: 'Needs quick review',
          },
        ]
      : []),
    {
      label: 'Unread messages',
      count: attention.unreadMessages,
      href: '/admin/messages',
      icon: Mail,
      tone: 'bg-sky-50 text-sky-800',
      hint: 'Customer questions',
    },
    {
      label: 'Low stock items',
      count: attention.lowStock,
      href: '/admin/products?filter=low-stock',
      icon: AlertTriangle,
      tone: 'bg-rose-50 text-rose-800',
      hint: 'Under 5 units left',
    },
  ];

  const totalPendingTasks =
    attention.ordersToShip +
    attention.paymentChecks +
    attention.unreadMessages +
    attention.lowStock;

  return (
    <div className="space-y-6 animate-fade-in">
      <AdminPageHeader
        title="Dashboard"
        description="Here is what needs attention today and how your store is doing."
      />

      {/* Action-First Strip */}
      <section aria-label="Needs your attention" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1C1917]">
            Needs your attention
          </h2>
          {totalPendingTasks === 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 size={14} />
              All caught up
            </span>
          )}
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${attentionItems.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
          {attentionItems.map((item) => {
            const Icon = item.icon;
            const hasWork = item.count > 0;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`group bg-white border rounded-xl p-4 flex items-center justify-between gap-3 transition-colors ${
                  hasWork
                    ? 'border-[#DFD2C0] hover:border-[#8F6E47]'
                    : 'border-[#E8E2DA] hover:border-[#D6CFC2]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      hasWork ? item.tone : 'bg-[#F5F3EF] text-[#68625B]'
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1C1917] truncate">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#68625B] truncate">
                      {hasWork ? item.hint : 'Nothing pending'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-xl font-semibold tabular-nums ${
                      hasWork ? 'text-[#1C1917]' : 'text-[#9C948A]'
                    }`}
                  >
                    {item.count}
                  </span>
                  <ChevronRight
                    size={16}
                    className="text-[#9C948A] group-hover:text-[#1C1917] transition-colors"
                  />
                </div>
              </Link>
            );
          })}
        </div>

        {/* Show quick names only when low stock items exist */}
        {products.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-xs text-[#68625B]">Running low:</span>
            {products.slice(0, 5).map((item) => (
              <Link
                key={item.id}
                href="/admin/products?filter=low-stock"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E8E2DA] hover:border-rose-300 rounded-full text-xs text-[#1C1917] transition-colors"
              >
                <span className="truncate max-w-[160px]">{item.name}</span>
                <span className="text-rose-700 font-medium tabular-nums">
                  {item.stockQuantity} left
                </span>
              </Link>
            ))}
            {attention.lowStock > 5 && (
              <Link
                href="/admin/products?filter=low-stock"
                className="text-xs font-medium text-[#785B38] hover:underline"
              >
                +{attention.lowStock - 5} more
              </Link>
            )}
          </div>
        )}
      </section>

      {/* 4 Key Metrics */}
      <section aria-label="Store totals" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: 'Total sales',
            value: formatPrice(stats.grossRevenue),
            hint: 'Paid and delivered orders',
            icon: IndianRupee,
          },
          {
            label: 'Orders',
            value: stats.totalOrders.toString(),
            hint: 'All orders placed',
            icon: ShoppingBag,
          },
          {
            label: 'Products',
            value: stats.totalProducts.toString(),
            hint: 'Items in your catalog',
            icon: Package,
          },
          {
            label: 'Customers',
            value: stats.activeCustomers.toString(),
            hint: 'Registered accounts',
            icon: Users,
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <AdminCard key={stat.label} padding="md" className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#68625B]">{stat.label}</span>
                <Icon size={15} className="text-[#9C948A] shrink-0" />
              </div>
              <span className="text-2xl sm:text-[26px] font-semibold text-[#1C1917] tracking-tight tabular-nums">
                {stat.value}
              </span>
              <span className="text-xs text-[#68625B]">{stat.hint}</span>
            </AdminCard>
          );
        })}
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AdminCard padding="md" className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">Sales (last 7 days)</h2>
            <p className="text-xs text-[#68625B]">Daily revenue from confirmed orders</p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartSalesData}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="adminSalesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8F6E47" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#8F6E47" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFECE6" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#68625B', fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#68625B', fontSize: 12 }}
                  tickFormatter={(value) => `₹${value >= 1000 ? `${value / 1000}k` : value}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E8E2DA',
                    boxShadow: '0 4px 12px rgba(28,25,23,0.06)',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [formatPrice(Number(value)), 'Sales']}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#8F6E47"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#adminSalesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </AdminCard>

        <AdminCard padding="md" className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Best sellers</h2>
              <p className="text-xs text-[#68625B]">Most popular items by units sold</p>
            </div>
          </div>
          <div className="h-[260px] w-full">
            {topProducts.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topProducts}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#EFECE6" />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#68625B', fontSize: 12 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#1C1917', fontSize: 12 }}
                    width={120}
                    tickFormatter={(val: unknown) =>
                      typeof val === 'string' && val.length > 18 ? `${val.slice(0, 18)}…` : String(val)
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E8E2DA',
                      boxShadow: '0 4px 12px rgba(28,25,23,0.06)',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      name === 'quantity' ? `${value} sold` : formatPrice(Number(value)),
                      name === 'quantity' ? 'Units' : 'Sales',
                    ]}
                  />
                  <Bar dataKey="quantity" fill="#8F6E47" radius={[0, 6, 6, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <AdminEmptyState
                  icon={<Package size={18} />}
                  title="No sales yet"
                  description="Your best-selling products will show up here once orders are completed."
                />
              </div>
            )}
          </div>
        </AdminCard>
      </div>

      {/* Recent Orders */}
      <AdminCard>
        <div className="px-5 py-4 border-b border-[#E8E2DA] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">Recent orders</h2>
            <p className="text-xs text-[#68625B]">Click any order to view details or ship it</p>
          </div>
          <Link
            href="/admin/orders"
            className="text-sm font-medium text-[#785B38] hover:underline inline-flex items-center gap-0.5 shrink-0"
          >
            View all
            <ChevronRight size={15} />
          </Link>
        </div>

        {orders.length === 0 ? (
          <AdminEmptyState
            icon={<ShoppingBag size={18} />}
            title="No orders yet"
            description="New customer orders will appear here right away."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B]">
                    <th className="px-5 py-3">Order</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2DA]">
                  {orders.slice(0, 5).map((order) => (
                    <tr key={order.id} className="hover:bg-[#FAF9F7] transition-colors">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/admin/orders?order=${order.id}`}
                          className="font-mono text-xs font-semibold text-[#1C1917] hover:text-[#785B38] hover:underline"
                        >
                          #{order.id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-[#1C1917]">
                        {order.customerName}
                      </td>
                      <td className="px-5 py-3.5">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-5 py-3.5 text-[#68625B]">{order.date}</td>
                      <td className="px-5 py-3.5 text-right font-semibold text-[#1C1917] tabular-nums">
                        {formatPrice(order.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile List */}
            <ul className="sm:hidden divide-y divide-[#E8E2DA]">
              {orders.slice(0, 5).map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/orders?order=${order.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF9F7]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-[#1C1917] truncate">
                          {order.customerName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#68625B]">
                        <span className="font-mono">#{order.id.slice(0, 8)}</span>
                        <span>·</span>
                        <span>{order.date}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-sm font-semibold text-[#1C1917] tabular-nums">
                        {formatPrice(order.amount)}
                      </span>
                      <OrderStatusBadge status={order.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </AdminCard>
    </div>
  );
}
