import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/Breadcrumbs';
import { JsonLd } from '@/components/shared/JsonLd';
import { SKIN_TYPES } from '@/lib/skin-types';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
} from '@/lib/seo';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Shop by Skin Type — Oily, Dry, Combination & Sensitive',
  description:
    'Find genuine facial kits, serums, face masks, and cleansers matched to your exact skin type. Fast shipping from Mumbai across India.',
  path: '/skin-type',
});

export default function SkinTypesIndexPage() {
  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Skin Types', path: '/skin-type' },
  ];

  return (
    <div className="min-h-screen bg-primary pb-20">
      <JsonLd
        data={buildCollectionPageJsonLd({
          name: 'Shop by Skin Type',
          description: 'Curated skincare and facial kits tailored for every Indian skin type.',
          path: '/skin-type',
        })}
      />
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbs)} />
      <JsonLd
        data={buildItemListJsonLd(
          SKIN_TYPES.map((s) => ({
            name: s.headline,
            path: `/skin-type/${s.slug}`,
          })),
          'Shop by Skin Type'
        )}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 border-b border-border/40">
        <Breadcrumbs items={breadcrumbs} />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-2xl mb-12">
          <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-accent block mb-2">
            Personalized Care
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-text-main font-normal mb-4">
            Shop by Skin Type
          </h1>
          <p className="text-sm sm:text-base text-text-muted font-light leading-relaxed">
            Pick your skin type below to explore dermatologist-trusted skincare, facial kits, and expert routine tips suited for Indian climate and Mumbai humidity.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {SKIN_TYPES.map((skin) => (
            <Link
              key={skin.slug}
              href={`/skin-type/${skin.slug}`}
              className="group bg-white rounded-3xl border border-border/60 p-7 flex flex-col justify-between hover:border-accent/40 hover:shadow-md transition-all"
            >
              <div>
                <div className="w-10 h-10 rounded-full bg-secondary border border-border flex items-center justify-center text-accent mb-5">
                  <Sparkles size={18} />
                </div>
                <h2 className="font-serif text-2xl text-text-main group-hover:text-accent transition-colors mb-3">
                  {skin.name}
                </h2>
                <p className="text-sm text-text-muted font-light leading-relaxed">
                  {skin.description}
                </p>
              </div>
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-accent mt-6">
                <span>Explore Picks</span>
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-1"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
