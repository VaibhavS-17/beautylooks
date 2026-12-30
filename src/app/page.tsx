import type { Metadata } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import HomeClient from './HomeClient';
import { SITE_NAME, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: `${SITE_NAME} | Genuine Skincare, Facial Kits & Cosmetics Online in India`,
    description:
      'Simple • Genuine • Affordable. Shop 100% authentic salon-grade facial kits, serums, face masks, and cosmetics online in India with fast delivery from Mumbai.',
    path: '/',
  }),
  title: {
    absolute: `${SITE_NAME} | Genuine Skincare, Facial Kits & Cosmetics Online in India`,
  },
};

export const revalidate = 3600;

export default async function Homepage() {
  const supabase = createPublicClient();

  // Fetch all homepage data concurrently in parallel
  const [
    { data: featuredProducts },
    { data: categoriesData },
    { data: blogPostsData },
    { data: siteSettings },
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
        brands (name),
        reviews (rating)
      `)
      .eq('is_active', true)
      .eq('is_featured', true)
      .limit(4),
    supabase
      .from('categories')
      .select('id, name, slug, description, image_url')
      .order('name'),
    supabase
      .from('blog_posts')
      .select('id, title, slug, excerpt, cover_image, published_at, created_at')
      .eq('is_published', true)
      .order('published_at', { ascending: false })
      .limit(3),
    supabase
      .from('site_settings')
      .select('*')
      .eq('id', 'default')
      .single(),
  ]);

  // Map to format HomeClient expects (brand name flattening)
  const mappedFeaturedProducts = (featuredProducts || []).map((p: any) => {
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
      brand: p.brands?.name || 'Unknown',
      badge: p.sale_price ? 'sale' : 'bestseller',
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

  const mappedBlogPosts = (blogPostsData || []).map((b: any) => ({
    id: b.id,
    title: b.title,
    slug: b.slug,
    excerpt: b.excerpt,
    coverImage: b.cover_image,
    publishedAt: new Date(b.published_at || b.created_at).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }));

  return (
    <HomeClient 
      featuredProducts={mappedFeaturedProducts as any} 
      categories={mappedCategories as any} 
      blogPosts={mappedBlogPosts as any}
      siteSettings={siteSettings || {
        hero_title: 'Unveil Your Radiance',
        hero_subtitle: 'The Autumn Collection',
        hero_description: 'Simple. Genuine. Affordable. Experience professional results at home with Mumbai\'s most trusted curated beauty sets.',
        hero_image_url: '/images/hero-beauty.png',
        hero_mobile_image_url: '/images/hero-beauty.png',
        hero_button_text: 'Shop Collection',
        hero_button_link: '/products'
      }}
    />
  );
}
