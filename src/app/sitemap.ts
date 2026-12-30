import type { MetadataRoute } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import { SITE_URL } from '@/lib/seo';
import { SKIN_TYPES } from '@/lib/skin-types';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = (
    [
      { path: '', priority: 1.0, changeFrequency: 'daily' },
      { path: '/products', priority: 0.9, changeFrequency: 'daily' },
      { path: '/categories', priority: 0.9, changeFrequency: 'weekly' },
      { path: '/brands', priority: 0.8, changeFrequency: 'weekly' },
      { path: '/skin-type', priority: 0.8, changeFrequency: 'monthly' },
      { path: '/blog', priority: 0.8, changeFrequency: 'weekly' },
      { path: '/about', priority: 0.6, changeFrequency: 'monthly' },
      { path: '/contact', priority: 0.6, changeFrequency: 'monthly' },
      { path: '/faq', priority: 0.7, changeFrequency: 'monthly' },
      { path: '/shipping', priority: 0.5, changeFrequency: 'monthly' },
      { path: '/returns', priority: 0.5, changeFrequency: 'monthly' },
      { path: '/terms', priority: 0.3, changeFrequency: 'yearly' },
      { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
    ] as const
  ).map(({ path, priority, changeFrequency }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency,
    priority,
  }));

  const skinTypeUrls: MetadataRoute.Sitemap = SKIN_TYPES.map((skin) => ({
    url: `${SITE_URL}/skin-type/${skin.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return [...staticRoutes, ...skinTypeUrls];
  }

  try {
    const supabase = createPublicClient();

    const [
      { data: products },
      { data: blogs },
      { data: categories },
      { data: brands },
    ] = await Promise.all([
      supabase
        .from('products')
        .select('slug, updated_at')
        .eq('is_active', true),
      supabase
        .from('blog_posts')
        .select('slug, updated_at, published_at')
        .eq('is_published', true),
      supabase
        .from('categories')
        .select('slug'),
      supabase
        .from('brands')
        .select('slug'),
    ]);

    const categoryUrls: MetadataRoute.Sitemap = (categories || []).map((category) => ({
      url: `${SITE_URL}/categories/${category.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    }));

    const brandUrls: MetadataRoute.Sitemap = (brands || []).map((brand) => ({
      url: `${SITE_URL}/brands/${brand.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    const productUrls: MetadataRoute.Sitemap = (products || []).map((product) => ({
      url: `${SITE_URL}/products/${product.slug}`,
      lastModified: product.updated_at ? new Date(product.updated_at) : now,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    const blogUrls: MetadataRoute.Sitemap = (blogs || []).map((blog) => ({
      url: `${SITE_URL}/blog/${blog.slug}`,
      lastModified: blog.updated_at
        ? new Date(blog.updated_at)
        : blog.published_at
          ? new Date(blog.published_at)
          : now,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));

    return [
      ...staticRoutes,
      ...categoryUrls,
      ...brandUrls,
      ...skinTypeUrls,
      ...productUrls,
      ...blogUrls,
    ];
  } catch {
    return [...staticRoutes, ...skinTypeUrls];
  }
}
