import React from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import AdminSidebar from './AdminSidebar';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Admin Management Console',
  description: 'Store management console for Beauty Looks Mumbai.',
  ...NO_INDEX_METADATA,
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  // Verify admin access
  const { data: { user } } = await supabase.auth.getUser();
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

  // Fetch lightweight counts for navigation badges
  const [
    { count: ordersCount },
    { count: productsCount },
    { count: reviewsCount },
    { count: categoriesCount },
    { count: brandsCount },
    { count: blogsCount },
    { count: discountsCount },
    { count: messagesCount },
    // WhatsApp automation temporarily disabled — re-enable later
    // waFailedRes
  ] = await Promise.all([
    supabase.from('orders').select('*', { count: 'exact', head: true }),
    supabase.from('products').select('*', { count: 'exact', head: true }),
    supabase.from('reviews').select('*', { count: 'exact', head: true }),
    supabase.from('categories').select('*', { count: 'exact', head: true }),
    supabase.from('brands').select('*', { count: 'exact', head: true }),
    supabase.from('blog_posts').select('*', { count: 'exact', head: true }),
    supabase.from('discount_codes').select('*', { count: 'exact', head: true }),
    supabase.from('contact_messages').select('*', { count: 'exact', head: true }).eq('status', 'unread'),
    // supabase.from('whatsapp_logs').select('*', { count: 'exact', head: true }).eq('status', 'failed'),
  ]);

  const counts = {
    orders: ordersCount || 0,
    products: productsCount || 0,
    reviews: reviewsCount || 0,
    categories: categoriesCount || 0,
    brands: brandsCount || 0,
    blogs: blogsCount || 0,
    discounts: discountsCount || 0,
    messages: messagesCount || 0,
    whatsappFailed: 0, // waFailedRes.error ? 0 : (waFailedRes.count || 0),
  };

  return (
    <div className="w-full h-screen bg-[#FBF9F6] text-[#1C1917] flex flex-col md:flex-row font-sans overflow-hidden">
      <AdminSidebar counts={counts} />
      <main className="flex-1 overflow-y-auto flex flex-col justify-between">
        <div className="p-4 sm:p-6 lg:p-8 flex-1">
          {children}
        </div>
        <footer className="mt-16 text-center text-[10px] uppercase font-bold tracking-widest text-[#8A8177] select-none border-t border-[#EFECE6] py-4 bg-[#FBF9F6]">
          Beauty Looks Mumbai · Admin Management Console
        </footer>
      </main>
    </div>
  );
}
