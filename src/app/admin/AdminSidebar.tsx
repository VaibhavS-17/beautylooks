'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  ShoppingBag,
  Mail,
  Percent,
  Package,
  Tag,
  Award,
  Star,
  Settings,
  HelpCircle,
  FileText,
  Menu,
  X,
  ArrowLeft,
  ExternalLink,
  // WhatsApp automation temporarily disabled — re-enable later
  // MessageCircle,
} from 'lucide-react';

interface AdminSidebarProps {
  counts: {
    ordersToHandle: number;
    unreadMessages: number;
  };
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  href: string;
  badge?: number;
  badgeTone?: 'accent' | 'info';
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export default function AdminSidebar({ counts }: AdminSidebarProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const navGroups: NavGroup[] = [
    {
      label: 'Home',
      items: [{ id: 'dashboard', label: 'Dashboard', icon: Home, href: '/admin' }],
    },
    {
      label: 'Sales',
      items: [
        {
          id: 'orders',
          label: 'Orders',
          icon: ShoppingBag,
          href: '/admin/orders',
          badge: counts.ordersToHandle > 0 ? counts.ordersToHandle : undefined,
          badgeTone: 'accent',
        },
        {
          id: 'messages',
          label: 'Messages',
          icon: Mail,
          href: '/admin/messages',
          badge: counts.unreadMessages > 0 ? counts.unreadMessages : undefined,
          badgeTone: 'info',
        },
        { id: 'discounts', label: 'Discounts', icon: Percent, href: '/admin/discounts' },
      ],
    },
    {
      label: 'Catalog',
      items: [
        { id: 'products', label: 'Products', icon: Package, href: '/admin/products' },
        { id: 'categories', label: 'Categories', icon: Tag, href: '/admin/categories' },
        { id: 'brands', label: 'Brands', icon: Award, href: '/admin/brands' },
        { id: 'reviews', label: 'Reviews', icon: Star, href: '/admin/reviews' },
      ],
    },
    {
      label: 'Store & Content',
      items: [
        { id: 'settings', label: 'Store settings', icon: Settings, href: '/admin/settings' },
        { id: 'faqs', label: 'Common FAQs', icon: HelpCircle, href: '/admin/faqs' },
        { id: 'blogs', label: 'Journal', icon: FileText, href: '/admin/blogs' },
        // WhatsApp automation temporarily disabled — re-enable later
        // { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, href: '/admin/whatsapp' },
      ],
    },
  ];

  const isRouteActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  return (
    <>
      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 bg-[#23201E] text-[#F5F2EE] border-b border-[#322E2B] px-4 py-3 flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#1C1917] border border-[#3E3934] overflow-hidden shrink-0">
            <img
              src="/images/brand/logo.png"
              alt="Beauty Looks"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <span className="block font-semibold text-sm text-[#F5F2EE] leading-tight truncate">
              Beauty Looks
            </span>
            <span className="block text-[11px] text-[#B8B0A6] leading-tight">
              Store admin
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className="p-2 rounded-lg text-[#F5F2EE] hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
      </header>

      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 bg-[#1C1917]/50 z-40 backdrop-blur-[1px]"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#23201E] text-[#F5F2EE] flex flex-col justify-between shrink-0 border-r border-[#322E2B] select-none h-screen overflow-y-auto no-scrollbar transform transition-transform duration-200 ease-out md:translate-x-0 md:sticky md:top-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-5 py-4 border-b border-[#322E2B] flex items-center justify-between gap-2">
            <Link
              href="/admin"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center gap-3 min-w-0"
            >
              <div className="w-9 h-9 rounded-full bg-[#1C1917] border border-[#3E3934] overflow-hidden shrink-0">
                <img
                  src="/images/brand/logo.png"
                  alt="Beauty Looks"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm text-[#F5F2EE] leading-tight truncate">
                  Beauty Looks
                </div>
                <div className="text-xs text-[#B8B0A6] leading-tight">
                  Store admin
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-[#B8B0A6] hover:text-[#F5F2EE] hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="px-3 py-4 space-y-5" aria-label="Admin navigation">
            {navGroups.map((group) => (
              <div key={group.label}>
                <div className="px-3 mb-1.5 text-xs font-medium text-[#8C847B]">
                  {group.label}
                </div>
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isRouteActive(item.href);

                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                            active
                              ? 'bg-[#342F2B] text-[#FAF8F5] font-medium border border-[#463F39]'
                              : 'text-[#C2BBB2] hover:bg-white/5 hover:text-[#FAF8F5] border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              size={16}
                              className={active ? 'text-[#D6B992] shrink-0' : 'text-[#9A9188] shrink-0'}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge !== undefined && (
                            <span
                              className={`text-xs font-medium px-2 py-0.5 rounded-full tabular-nums ${
                                item.badgeTone === 'info'
                                  ? 'bg-sky-500/20 text-sky-200'
                                  : 'bg-[#8F6E47]/30 text-[#E5CFAF]'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-[#322E2B] space-y-0.5">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-[#D6B992] hover:bg-white/5 transition-colors"
          >
            <span>View store</span>
            <ExternalLink size={14} className="shrink-0" />
          </Link>
          <Link
            href="/account/orders"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[#B8B0A6] hover:bg-white/5 hover:text-[#FAF8F5] transition-colors"
          >
            <ArrowLeft size={15} className="text-[#9A9188] shrink-0" />
            <span>Back to account</span>
          </Link>
        </div>
      </aside>
    </>
  );
}
