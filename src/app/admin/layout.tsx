import React from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import AdminSidebar from './AdminSidebar';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: {
    default: 'Store Admin',
    template: '%s | Beauty Looks Mumbai',
  },
  description: 'Manage orders, products, and settings for Beauty Looks Mumbai.',
  ...NO_INDEX_METADATA,
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/login?redirect=/admin');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    redirect('/account');
  }

  // Only fetch counts that actually need the owner's attention
  const [{ count: ordersActionCount }, { count: unreadMessagesCount }] =
    await Promise.all([
      supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .in('status', ['confirmed', 'payment_verifying']),
      supabase
        .from('contact_messages')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'unread'),
    ]);

  const counts = {
    ordersToHandle: ordersActionCount || 0,
    unreadMessages: unreadMessagesCount || 0,
  };

  return (
    <div className="w-full min-h-screen md:h-screen bg-[#FAF9F7] text-[#1C1917] flex flex-col md:flex-row font-sans md:overflow-hidden">
      <AdminSidebar counts={counts} />
      <main className="flex-1 md:overflow-y-auto flex flex-col justify-between min-w-0">
        <div className="p-4 sm:p-6 lg:p-8 w-full max-w-[1320px] mx-auto flex-1">
          {children}
        </div>
        <footer className="mt-10 text-center text-xs text-[#68625B] select-none border-t border-[#E8E2DA] py-4 bg-[#FAF9F7]">
          Beauty Looks Mumbai · Store Admin
        </footer>
      </main>
    </div>
  );
}
