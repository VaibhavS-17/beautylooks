import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createPublicClient } from '@/lib/supabase/public';
import { CollectionPageView } from '@/components/product/CollectionPageView';
import { JsonLd } from '@/components/shared/JsonLd';
import { SKIN_TYPES, getSkinTypeBySlug } from '@/lib/skin-types';
import { CATALOG_CARD_SELECT, mapProductCard, type RawCatalogProduct } from '@/lib/catalog';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
  buildFaqJsonLd,
} from '@/lib/seo';

export const revalidate = 3600;

export function generateStaticParams() {
  return SKIN_TYPES.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const skin = getSkinTypeBySlug(slug);

  if (!skin) {
    return {
      title: 'Skin Type Not Found',
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: `${skin.headline} Online in India`,
    description: skin.metaDescription,
    path: `/skin-type/${skin.slug}`,
  });
}

export default async function SkinTypeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const skin = getSkinTypeBySlug(slug);

  if (!skin) {
    notFound();
  }

  const supabase = createPublicClient();
  let query = supabase
    .from('products')
    .select(CATALOG_CARD_SELECT)
    .eq('is_active', true);

  if (skin.slug !== 'all') {
    // Include products explicitly suited to this skin type OR universal 'all' formulas
    query = query.in('skin_type', [skin.slug, 'all']);
  }

  const { data: productsData } = await query
    .order('is_featured', { ascending: false })
    .order('created_at', { ascending: false });

  const products = ((productsData || []) as RawCatalogProduct[]).map(mapProductCard);
  const path = `/skin-type/${skin.slug}`;

  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Skin Types', path: '/skin-type' },
    { name: skin.name, path },
  ];

  return (
    <>
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: skin.headline,
          description: skin.description,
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
          skin.headline
        )}
      />
      <JsonLd data={buildFaqJsonLd(skin.faqs)} />

      <CollectionPageView
        breadcrumbs={breadcrumbs}
        eyebrow="Skin Type Guide"
        title={skin.headline}
        description={skin.description}
        products={products}
        relatedLinksTitle="Browse Other Skin Types"
        relatedLinks={SKIN_TYPES.map((s) => ({
          label: s.name,
          href: `/skin-type/${s.slug}`,
          active: s.slug === skin.slug,
        }))}
        tipsTitle={`Skincare Tips for ${skin.name}`}
        tips={skin.tips}
        faqs={skin.faqs}
      />
    </>
  );
}
