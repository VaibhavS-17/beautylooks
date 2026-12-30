import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import { Breadcrumbs } from '@/components/shared/Breadcrumbs';
import { JsonLd } from '@/components/shared/JsonLd';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
} from '@/lib/seo';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Shop by Brand — Authentic Beauty Brands Online in India',
  description:
    'Browse 100% genuine beauty and skincare brands stocked at Beauty Looks Mumbai with fast delivery across Mumbai and India.',
  path: '/brands',
});

export default async function BrandsIndexPage() {
  const supabase = createPublicClient();
  const { data: brands } = await supabase
    .from('brands')
    .select('id, name, slug, logo_url')
    .order('name');

  const list = brands || [];
  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Brands', path: '/brands' },
  ];

  return (
    <div className="min-h-screen bg-primary pb-20">
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: 'Shop by Brand',
          description: 'Authentic skincare and cosmetic brands available at Beauty Looks Mumbai.',
          path: '/brands',
        })}
      />
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbs)} />
      <JsonLd
        data={buildItemListJsonLd(
          list.map((b) => ({
            name: b.name,
            path: `/brands/${b.slug}`,
            image: b.logo_url,
          })),
          'Beauty Brands'
        )}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 border-b border-border/40">
        <Breadcrumbs items={breadcrumbs} />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-2xl mb-12">
          <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-accent block mb-2">
            Trusted Labels
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-text-main font-normal mb-4">
            Shop by Brand
          </h1>
          <p className="text-sm sm:text-base text-text-muted font-light leading-relaxed">
            Every brand on Beauty Looks Mumbai is 100% authentic and sourced directly from verified distributors — delivered across Mumbai and all of India.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {list.map((brand) => (
            <Link
              key={brand.id}
              href={`/brands/${brand.slug}`}
              className="group bg-white rounded-2xl border border-border/60 p-6 flex flex-col items-center justify-center text-center hover:border-accent/40 hover:shadow-md transition-all min-h-[160px]"
            >
              {brand.logo_url ? (
                <div className="relative w-24 h-16 mb-4">
                  <Image
                    src={brand.logo_url}
                    alt={`${brand.name} logo`}
                    fill
                    sizes="96px"
                    className="object-contain"
                  />
                </div>
              ) : (
                <div className="w-14 h-14 rounded-full bg-secondary border border-border flex items-center justify-center font-serif text-xl text-accent mb-4">
                  {brand.name.charAt(0).toUpperCase()}
                </div>
              )}
              <h2 className="font-serif text-lg text-text-main group-hover:text-accent transition-colors">
                {brand.name}
              </h2>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
