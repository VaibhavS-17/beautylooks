import React from 'react';
import { createClient } from '@/lib/supabase/server';
import BrandsClient from './BrandsClient';

export const dynamic = 'force-dynamic';

export default async function AdminBrandsPage() {
  const supabase = await createClient();

  const { data: brandsData, error } = await supabase
    .from('brands')
    .select('*')
    .order('name');

  if (error) {
    console.error('Error fetching admin brands:', error);
  }

  const mappedBrands = (brandsData || []).map((b: any) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logo_url: b.logo_url,
    description: b.description || null,
    meta_title: b.meta_title || null,
    meta_description: b.meta_description || null,
  }));

  return <BrandsClient initialBrands={mappedBrands} />;
}
