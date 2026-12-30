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
  title: 'Shop by Category — Skincare, Facial Kits & Cosmetics',
  description:
    'Explore all beauty and skincare categories at Beauty Looks Mumbai. 100% genuine facial kits, serums, face masks, and cleansers delivered across Mumbai and India.',
  path: '/categories',
});

export default async function CategoriesIndexPage() {
  const supabase = createPublicClient();
  const { data: categories } = await supabase
    .from('categories')
    .select('id, name, slug, description, image_url')
    .order('name');

  const list = categories || [];
  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Categories', path: '/categories' },
  ];

  return (
    <div className="min-h-screen bg-primary pb-20">
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: 'Shop by Category',
          description: 'Browse all skincare and cosmetics categories at Beauty Looks Mumbai.',
          path: '/categories',
        })}
      />
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbs)} />
      <JsonLd
        data={buildItemListJsonLd(
          list.map((c) => ({
            name: c.name,
            path: `/categories/${c.slug}`,
            image: c.image_url,
          })),
          'Product Categories'
        )}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 border-b border-border/40">
        <Breadcrumbs items={breadcrumbs} />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-2xl mb-12">
          <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-accent block mb-2">
            Explore Store Aisles
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-text-main font-normal mb-4">
            Shop by Category
          </h1>
          <p className="text-sm sm:text-base text-text-muted font-light leading-relaxed">
            Discover salon-grade beauty essentials organized by category. 100% genuine stock shipped fast from Mumbai across all of India.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-8">
          {list.map((category) => (
            <Link
              key={category.id}
              href={`/categories/${category.slug}`}
              className="group block bg-white rounded-2xl border border-border/60 overflow-hidden hover:border-accent/40 hover:shadow-md transition-all"
            >
              <div className="relative aspect-[4/5] w-full bg-secondary overflow-hidden">
                {category.image_url ? (
                  <Image
                    src={category.image_url}
                    alt={category.name}
                    fill
                    sizes="(max-width: 640px) 50vw, 25vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#8F6E47] to-[#1C1917] flex items-center justify-center p-6 text-center text-white">
                    <span className="font-serif text-xl sm:text-2xl">{category.name}</span>
                  </div>
                )}
              </div>
              <div className="p-4">
                <h2 className="font-serif text-lg text-text-main group-hover:text-accent transition-colors">
                  {category.name}
                </h2>
                {category.description && (
                  <p className="text-xs text-text-muted font-light line-clamp-2 mt-1">
                    {category.description}
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
