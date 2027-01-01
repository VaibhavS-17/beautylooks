import type { Metadata } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import BlogDetailClient from './BlogDetailClient';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/shared/JsonLd';
import {
  CATALOG_CARD_SELECT,
  mapProductCard,
  type CatalogCardProduct,
  type RawCatalogProduct,
} from '@/lib/catalog';
import {
  buildPageMetadata,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
} from '@/lib/seo';

function pickRelatedProducts(
  postText: string,
  products: CatalogCardProduct[],
  limit = 4,
  preferredCategorySlug?: string | null
): CatalogCardProduct[] {
  const haystack = postText.toLowerCase();
  const preferredCat = preferredCategorySlug?.trim().toLowerCase() || null;
  const scored = products
    .filter((p) => p.stockQuantity > 0)
    .map((p) => {
      let score = p.isFeatured ? 1 : 0;
      if (preferredCat && p.categorySlug?.toLowerCase() === preferredCat) {
        score += 10;
      }
      const tokens = [p.name, p.category, p.brand, p.skinType]
        .join(' ')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !['with', 'from', 'skin', 'care', 'beauty', 'looks', 'mumbai', 'unknown'].includes(t));
      const uniqueTokens = new Set(tokens);
      for (const token of uniqueTokens) {
        if (haystack.includes(token)) score += 3;
      }
      if (p.skinType && p.skinType !== 'all' && haystack.includes(p.skinType.toLowerCase())) {
        score += 4;
      }
      return { product: p, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((s) => s.product);
}

export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const supabase = createPublicClient();
    const { data: posts, error } = await supabase
      .from('blog_posts')
      .select('slug')
      .eq('is_published', true);

    if (error || !posts) return [];

    return posts.map((p) => ({
      slug: p.slug,
    }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const supabase = createPublicClient();
  const { data: post } = await supabase
    .from('blog_posts')
    .select('title, excerpt, content, cover_image, published_at, updated_at, created_at, is_published, meta_title, meta_description, primary_keyword')
    .eq('slug', slug)
    .single();

  if (!post || !post.is_published) {
    return {
      title: 'Article Not Found',
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: post.meta_title?.trim() || post.title,
    description: post.meta_description?.trim() || post.excerpt || post.content || post.title,
    path: `/blog/${slug}`,
    image: post.cover_image,
    type: 'article',
    publishedTime: post.published_at || post.created_at || undefined,
    modifiedTime: post.updated_at || post.published_at || post.created_at || undefined,
    authors: ['Beauty Looks Mumbai Team'],
    keywords: post.primary_keyword ? [post.primary_keyword] : undefined,
  });
}

export default async function BlogPostDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = createPublicClient();

  const { data: postData, error } = await supabase
    .from('blog_posts')
    .select('*')
    .eq('slug', slug)
    .single();

  if (error || !postData || !postData.is_published) {
    notFound();
  }

  const estimateReadTime = (text?: string | null) =>
    Math.max(2, Math.ceil(((text || '').trim().split(/\s+/).filter(Boolean).length) / 180));

  const mappedPost = {
    id: postData.id,
    title: postData.title,
    slug: postData.slug,
    content: postData.content,
    excerpt: postData.excerpt,
    coverImage: postData.cover_image,
    authorName: 'Beauty Looks Mumbai Team',
    isPublished: postData.is_published,
    readTime: estimateReadTime(postData.content),
    publishedAt: new Date(postData.published_at || postData.created_at).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  };

  const [{ data: relatedPostsData }, { data: productsData }] = await Promise.all([
    supabase
      .from('blog_posts')
      .select('*')
      .eq('is_published', true)
      .neq('id', mappedPost.id)
      .limit(2),
    supabase
      .from('products')
      .select(CATALOG_CARD_SELECT)
      .eq('is_active', true)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(24),
  ]);

  const allProducts = ((productsData || []) as RawCatalogProduct[]).map(mapProductCard);
  const relatedProducts = pickRelatedProducts(
    `${postData.title} ${postData.primary_keyword || ''} ${postData.excerpt || ''} ${postData.content || ''}`,
    allProducts,
    4,
    postData.related_category_slug
  );

  const mappedRelatedPosts = (relatedPostsData || []).map((b: any) => ({
    id: b.id,
    title: b.title,
    slug: b.slug,
    content: b.content,
    excerpt: b.excerpt,
    coverImage: b.cover_image,
    authorName: 'Beauty Looks Mumbai Team',
    isPublished: b.is_published,
    readTime: estimateReadTime(b.content),
    publishedAt: new Date(b.published_at || b.created_at).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }));

  return (
    <>
      <JsonLd
        data={buildArticleJsonLd({
          title: postData.title,
          slug: postData.slug,
          description: postData.excerpt || postData.content,
          image: postData.cover_image,
          authorName: 'Beauty Looks Mumbai Team',
          publishedAt: postData.published_at || postData.created_at,
          updatedAt: postData.updated_at || postData.published_at || postData.created_at,
        })}
      />
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
          { name: postData.title, path: `/blog/${postData.slug}` },
        ])}
      />
      <BlogDetailClient
        post={mappedPost}
        relatedPosts={mappedRelatedPosts}
        relatedProducts={relatedProducts}
      />
    </>
  );
}
