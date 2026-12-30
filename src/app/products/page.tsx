import { createPublicClient } from '@/lib/supabase/public';
import ProductsClient from './ProductsClient';
import { Metadata } from 'next';
import { JsonLd } from '@/components/shared/JsonLd';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
} from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Shop Skincare, Facial Kits & Cosmetics Online in India',
  description:
    'Browse 100% genuine facial kits, serums, face masks, cleansers, and cosmetics at Beauty Looks Mumbai. Filter by category, brand, and skin type with fast delivery across India.',
  path: '/products',
});

export const revalidate = 3600;

export default async function ProductsPage() {
  const supabase = createPublicClient();

  // Fetch products, categories, and brands concurrently in parallel
  const [
    { data: productsData },
    { data: categoriesData },
    { data: brandsData },
  ] = await Promise.all([
    supabase
      .from('products')
      .select(`
        id,
        name,
        slug,
        description,
        short_description,
        price,
        sale_price,
        images,
        is_featured,
        is_active,
        stock_quantity,
        category_id,
        skin_type,
        brands (name),
        categories (name),
        reviews (rating)
      `)
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('categories')
      .select('id, name, slug, description, image_url')
      .order('name'),
    supabase
      .from('brands')
      .select('id, name, slug, logo_url')
      .order('name'),
  ]);

  const mappedProducts = (productsData || []).map((p: any) => {
    const revs = p.reviews || [];
    const reviewCount = revs.length;
    const rating = reviewCount > 0
      ? Math.round((revs.reduce((sum: number, r: any) => sum + r.rating, 0) / reviewCount) * 10) / 10
      : 0;

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      shortDescription: p.short_description,
      price: p.price,
      salePrice: p.sale_price,
      images: p.images || [],
      isFeatured: p.is_featured,
      isActive: p.is_active,
      stockQuantity: p.stock_quantity,
      brand: (p as any).brands?.name || 'Unknown',
      category: (p as any).categories?.name || 'Unknown',
      categoryId: p.category_id,
      skinType: p.skin_type || 'all',
      badge: p.sale_price ? 'sale' : p.is_featured ? 'bestseller' : 'new',
      rating,
      reviewCount,
    };
  });

  const mappedCategories = (categoriesData || []).map((c: any) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.image_url
  }));

  const mappedBrands = (brandsData || []).map((b: any) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logoUrl: b.logo_url
  }));

  return (
    <>
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: 'Shop All Products',
          description:
            '100% genuine facial kits, serums, face masks, cleansers, and cosmetics delivered across Mumbai and India.',
          path: '/products',
        })}
      />
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Shop', path: '/products' },
        ])}
      />
      <ProductsClient 
        products={mappedProducts as any} 
        allCategories={mappedCategories as any} 
        allBrands={mappedBrands as any} 
      />
    </>
  );
}
