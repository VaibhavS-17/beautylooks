import { createPublicClient } from '@/lib/supabase/public';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Metadata } from 'next';
import ProductDetailClient from './ProductDetailClient';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/shared/JsonLd';
import {
  buildPageMetadata,
  buildProductJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  normalizeFaqs,
} from '@/lib/seo';

export const revalidate = 3600;

// ── Pre-generate static HTML for active products at build time ──
export async function generateStaticParams() {
  try {
    const supabase = createPublicClient();
    const { data: products, error } = await supabase
      .from('products')
      .select('slug')
      .eq('is_active', true);

    if (error || !products) return [];

    return products.map((p) => ({
      slug: p.slug,
    }));
  } catch {
    return [];
  }
}

// ── Dynamic SEO & Open Graph ──
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const supabase = createPublicClient();
  const { data } = await supabase
    .from('products')
    .select('name, short_description, description, images, price, sale_price, is_active, meta_title, meta_description, brands (name), categories (name)')
    .eq('slug', slug)
    .single();

  if (!data || !data.is_active) {
    return {
      title: 'Product Not Found',
      robots: { index: false, follow: false },
    };
  }

  const price = data.sale_price || data.price;
  const brandName = (data as any).brands?.name;
  const categoryName = (data as any).categories?.name;
  const title = data.meta_title?.trim() || `${data.name} — ₹${price}`;
  const description =
    data.meta_description?.trim() ||
    data.short_description ||
    data.description ||
    `Buy genuine ${data.name}${brandName ? ` by ${brandName}` : ''}${categoryName ? ` (${categoryName})` : ''} online in India with fast delivery from Mumbai.`;
  const image = data.images?.[0] || '/images/hero-beauty.png';

  return buildPageMetadata({
    title,
    description,
    path: `/products/${slug}`,
    image,
  });
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = createPublicClient();

  const { data: productData, error } = await supabase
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
      skin_type,
      category_id,
      faqs,
      sku,
      gtin,
      image_alts,
      ingredients,
      how_to_use,
      benefits,
      brands (name, slug),
      categories (name, slug)
    `)
    .eq('slug', slug)
    .single();

  if (error || !productData || !productData.is_active) {
    notFound();
  }

  const mappedProduct = {
    id: productData.id,
    name: productData.name,
    slug: productData.slug,
    description: productData.description,
    shortDescription: productData.short_description,
    price: productData.price,
    salePrice: productData.sale_price,
    images: productData.images || [],
    isFeatured: productData.is_featured,
    isActive: productData.is_active,
    stockQuantity: productData.stock_quantity,
    skinType: (productData as any).skin_type,
    brand: (productData as any).brands?.name || 'Unknown',
    brandSlug: (productData as any).brands?.slug || undefined,
    category: (productData as any).categories?.name || 'Unknown',
    categorySlug: (productData as any).categories?.slug || undefined,
    categoryId: productData.category_id,
    badge: productData.sale_price ? 'sale' : productData.is_featured ? 'bestseller' : 'new',
    faqs: (productData as any).faqs || [],
    sku: (productData as any).sku || null,
    gtin: (productData as any).gtin || null,
    imageAlts: Array.isArray((productData as any).image_alts) ? (productData as any).image_alts : [],
    ingredients: (productData as any).ingredients || undefined,
    howToUse: (productData as any).how_to_use || undefined,
    benefits: (productData as any).benefits || undefined,
  };

  // Fetch related products, reviews, and site settings concurrently in parallel
  const [
    { data: relatedProductsData },
    { data: reviewsData },
    { data: siteSettingsData }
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
        brands (name),
        categories (name),
        reviews (rating)
      `)
      .eq('category_id', mappedProduct.categoryId)
      .neq('id', mappedProduct.id)
      .limit(4),
    // Read reviews + reviewer display name/avatar server-side (never exposes phone/role)
    (process.env.SUPABASE_SERVICE_ROLE_KEY ? createAdminClient() : supabase)
      .from('reviews')
      .select(`
        id,
        rating,
        comment,
        created_at,
        helpful_count,
        profiles (full_name, avatar_url)
      `)
      .eq('product_id', mappedProduct.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('site_settings')
      .select('common_faqs')
      .eq('id', 'default')
      .single(),
  ]);

  const mappedRelatedProducts = (relatedProductsData || []).map((p: any) => {
    const pReviews = p.reviews || [];
    const pCount = pReviews.length;
    const pAvg = pCount > 0
      ? pReviews.reduce((sum: number, r: any) => sum + r.rating, 0) / pCount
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
      brand: p.brands?.name || 'Unknown',
      category: p.categories?.name || 'Unknown',
      categoryId: p.category_id,
      badge: p.sale_price ? 'sale' : p.is_featured ? 'bestseller' : 'new',
      rating: Math.round(pAvg * 10) / 10,
      reviewCount: pCount
    };
  });

  const reviews = (reviewsData || []).map((r: any) => ({
    id: r.id,
    userName: r.profiles?.full_name || 'Anonymous',
    rating: r.rating as number,
    comment: r.comment as string,
    createdAt: r.created_at as string,
    avatarUrl: (r.profiles?.avatar_url as string) || null,
    helpfulCount: (r.helpful_count as number) || 0,
  }));

  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0
      ? reviews.reduce((sum: number, r: { rating: number }) => sum + r.rating, 0) / reviewCount
      : 0;

  const commonFaqs = siteSettingsData?.common_faqs || [];
  const roundedAverageRating = Math.round(averageRating * 10) / 10;
  const categorySlug = (productData as any).categories?.slug as string | undefined;

  const combinedFaqs = [
    ...normalizeFaqs(mappedProduct.faqs),
    ...normalizeFaqs(commonFaqs),
  ];

  const breadcrumbItems = [
    { name: 'Home', path: '/' },
    { name: 'Categories', path: '/categories' },
    ...(mappedProduct.category && mappedProduct.category !== 'Unknown' && categorySlug
      ? [{ name: mappedProduct.category, path: `/categories/${categorySlug}` }]
      : []),
    { name: mappedProduct.name, path: `/products/${mappedProduct.slug}` },
  ];

  return (
    <>
      <JsonLd
        data={buildProductJsonLd({
          name: mappedProduct.name,
          slug: mappedProduct.slug,
          description: mappedProduct.description,
          shortDescription: mappedProduct.shortDescription,
          images: mappedProduct.images,
          price: mappedProduct.price,
          salePrice: mappedProduct.salePrice,
          stockQuantity: mappedProduct.stockQuantity,
          brand: mappedProduct.brand,
          category: mappedProduct.category !== 'Unknown' ? mappedProduct.category : null,
          sku: mappedProduct.sku,
          gtin: mappedProduct.gtin,
          averageRating: roundedAverageRating,
          reviewCount,
          reviews,
        })}
      />
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbItems)} />
      <JsonLd data={buildFaqJsonLd(combinedFaqs)} />
      <ProductDetailClient
        product={mappedProduct as any}
        relatedProducts={mappedRelatedProducts as any}
        reviews={reviews as any}
        averageRating={roundedAverageRating}
        reviewCount={reviewCount}
        canReview={false}
        hasReviewed={false}
        currentUserId={null}
        commonFaqs={commonFaqs}
      />
    </>
  );
}
