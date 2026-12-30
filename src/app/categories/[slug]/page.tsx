import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createPublicClient } from '@/lib/supabase/public';
import { CollectionPageView } from '@/components/product/CollectionPageView';
import { JsonLd } from '@/components/shared/JsonLd';
import { CATALOG_CARD_SELECT, mapProductCard, type RawCatalogProduct } from '@/lib/catalog';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
  buildFaqJsonLd,
  normalizeFaqs,
  type FaqEntry,
} from '@/lib/seo';

export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from('categories').select('slug');
    return (data || []).map((c) => ({ slug: c.slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = createPublicClient();
  const { data: category } = await supabase
    .from('categories')
    .select('name, description, seo_intro, image_url, meta_title, meta_description')
    .eq('slug', slug)
    .single();

  if (!category) {
    return {
      title: 'Category Not Found',
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: category.meta_title?.trim() || `Buy ${category.name} Online in India`,
    description:
      category.meta_description?.trim() ||
      category.seo_intro ||
      category.description ||
      `Shop 100% genuine ${category.name.toLowerCase()} online at Beauty Looks Mumbai. Affordable prices with fast delivery in Mumbai and across India.`,
    path: `/categories/${slug}`,
    image: category.image_url,
  });
}

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = createPublicClient();

  const [{ data: category }, { data: allCategories }] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name, slug, description, seo_intro, image_url, faqs')
      .eq('slug', slug)
      .single(),
    supabase.from('categories').select('id, name, slug').order('name'),
  ]);

  if (!category) {
    notFound();
  }

  const { data: productsData } = await supabase
    .from('products')
    .select(CATALOG_CARD_SELECT)
    .eq('is_active', true)
    .eq('category_id', category.id)
    .order('is_featured', { ascending: false })
    .order('created_at', { ascending: false });

  const products = ((productsData || []) as RawCatalogProduct[]).map(mapProductCard);
  const path = `/categories/${category.slug}`;
  const description =
    category.seo_intro?.trim() ||
    category.description ||
    `Explore 100% genuine ${category.name.toLowerCase()} curated for salon-like results at home. Free standard delivery on orders above ₹499 across Mumbai and all of India.`;

  const customFaqs = normalizeFaqs(category.faqs);
  const faqs: FaqEntry[] = customFaqs.length
    ? customFaqs
    : [
        {
          question: `Are ${category.name.toLowerCase()} at Beauty Looks Mumbai 100% genuine?`,
          answer:
            'Yes. Every product is sourced directly from trusted distributors and brands — zero middlemen and zero counterfeit stock.',
        },
        {
          question: `How fast do you deliver ${category.name.toLowerCase()} in Mumbai and India?`,
          answer:
            'Orders ship from our Mumbai hub (400080). Mumbai delivery typically takes 2–4 business days (with express options on select pincodes), and Pan-India shipping takes 4–6 business days. Shipping is free over ₹499.',
        },
      ];

  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Categories', path: '/categories' },
    { name: category.name, path },
  ];

  return (
    <>
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: `${category.name} — Beauty Looks Mumbai`,
          description,
          path,
        })}
      />
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbs)} />
      <JsonLd
        data={buildItemListJsonLd(
          products.map((p) => ({
            name: p.name,
            path: `/products/${p.slug}`,
            image: p.images[0] || null,
          })),
          category.name
        )}
      />
      <JsonLd data={buildFaqJsonLd(faqs)} />

      <CollectionPageView
        breadcrumbs={breadcrumbs}
        eyebrow="Category Collection"
        title={category.name}
        description={description}
        imageUrl={category.image_url}
        products={products}
        relatedLinksTitle="Browse Other Categories"
        relatedLinks={(allCategories || []).map((c) => ({
          label: c.name,
          href: `/categories/${c.slug}`,
          active: c.slug === category.slug,
        }))}
        faqs={faqs}
      />
    </>
  );
}
