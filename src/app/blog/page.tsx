import { createPublicClient } from '@/lib/supabase/public';
import BlogClient from './BlogClient';
import { Metadata } from 'next';
import { JsonLd } from '@/components/shared/JsonLd';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
} from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Beauty & Skincare Guides Blog',
  description:
    'Expert skincare routines, facial kit guides, ingredient tips, and beauty advice tailored for Indian skin and Mumbai weather.',
  path: '/blog',
});

export const revalidate = 3600;

export default async function BlogPage() {
  const supabase = createPublicClient();

  const { data: blogPostsData } = await supabase
    .from('blog_posts')
    .select('id, title, slug, content, excerpt, cover_image, is_published, published_at, created_at')
    .eq('is_published', true)
    .order('published_at', { ascending: false });

  const mappedBlogPosts = (blogPostsData || []).map((b: any) => {
    const wordCount = (b.content || '').trim().split(/\s+/).filter(Boolean).length;
    return {
      id: b.id,
      title: b.title,
      slug: b.slug,
      content: b.content,
      excerpt: b.excerpt,
      coverImage: b.cover_image,
      authorName: 'Beauty Looks Mumbai Team',
      isPublished: b.is_published,
      readTime: Math.max(2, Math.ceil(wordCount / 180)),
      publishedAt: new Date(b.published_at || b.created_at).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    };
  });

  return (
    <>
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: 'Beauty & Skincare Guides',
          description:
            'Expert skincare routines, facial kit guides, and beauty tips for Indian skin.',
          path: '/blog',
        })}
      />
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
        ])}
      />
      <BlogClient blogPosts={mappedBlogPosts} />
    </>
  );
}
