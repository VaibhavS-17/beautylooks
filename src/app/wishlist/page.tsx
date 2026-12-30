import { createPublicClient } from '@/lib/supabase/public';
import WishlistClient from './WishlistClient';
import { Metadata } from 'next';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Wishlist',
  description: 'View your saved products.',
  ...NO_INDEX_METADATA,
};

export const revalidate = 3600;

export default async function WishlistPage() {
  const supabase = createPublicClient();

  const { data: productsData } = await supabase
    .from('products')
    .select(`
      id,
      name,
      slug,
      price,
      sale_price,
      stock_quantity,
      images,
      brands (name)
    `)
    .eq('is_active', true);

  const mappedProducts = (productsData || []).map((p: any) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    salePrice: p.sale_price,
    stockQuantity: p.stock_quantity,
    images: p.images || [],
    brand: (p as any).brands?.name || 'Unknown',
  }));

  return <WishlistClient products={mappedProducts} />;
}
