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
} from '@/lib/seo';

export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from('brands').select('slug');
    return (data || []).map((b) => ({ slug: b.slug }));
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
  const { data: brand } = await supabase
    .from('brands')
    .select('name, logo_url, description, meta_title, meta_description')
    .eq('slug', slug)
    .single();

  if (!brand) {
    return {
      title: 'Brand Not Found',
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: brand.meta_title?.trim() || `Buy ${brand.name} Products Online in India`,
    description:
      brand.meta_description?.trim() ||
      brand.description ||
      `Shop 100% genuine ${brand.name} skincare, facial kits, and cosmetics online at Beauty Looks Mumbai. Fast delivery in Mumbai and across India.`,
    path: `/brands/${slug}`,
    image: brand.logo_url,
  });
}

export default async function BrandDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = createPublicClient();

  const [{ data: brand }, { data: allBrands }] = await Promise.all([
    supabase
      .from('brands')
      .select('id, name, slug, logo_url, description, faqs')
      .eq('slug', slug)
      .single(),
    supabase.from('brands').select('id, name, slug').order('name'),
  ]);

  if (!brand) {
    notFound();
  }

  const { data: productsData } = await supabase
    .from('products')
    .select(CATALOG_CARD_SELECT)
    .eq('is_active', true)
    .eq('brand_id', brand.id)
    .order('is_featured', { ascending: false })
    .order('created_at', { ascending: false });

  const products = ((productsData || []) as RawCatalogProduct[]).map(mapProductCard);
  const path = `/brands/${brand.slug}`;
  const description =
    brand.description?.trim() ||
    `Shop 100% authentic ${brand.name} beauty and skincare products at Beauty Looks Mumbai. Direct distributor sourcing with fast Mumbai delivery and Pan-India shipping (free above ₹499).`;
  const faqs = normalizeFaqs(brand.faqs);

  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Brands', path: '/brands' },
    { name: brand.name, path },
  ];

  return (
    <>
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: `${brand.name} — Beauty Looks Mumbai`,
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
          brand.name
        )}
      />

      <JsonLd data={buildFaqJsonLd(faqs)} />

      <CollectionPageView
        breadcrumbs={breadcrumbs}
        eyebrow="Brand Store"
        title={brand.name}
        description={description}
        imageUrl={brand.logo_url}
        imageFit="contain"
        products={products}
        relatedLinksTitle="Browse Other Brands"
        relatedLinks={(allBrands || []).map((b) => ({
          label: b.name,
          href: `/brands/${b.slug}`,
          active: b.slug === brand.slug,
        }))}
        faqs={faqs}
      />
    </>
  );
}
