import Link from 'next/link';
import Image from 'next/image';
import { ChevronDown, Sparkles, ArrowRight } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/Breadcrumbs';
import { StarRating } from '@/components/product/StarRating';
import { formatPrice, getDiscountPercent } from '@/lib/data';
import type { CatalogCardProduct } from '@/lib/catalog';
import type { BreadcrumbEntry, FaqEntry } from '@/lib/seo';

interface RelatedLink {
  label: string;
  href: string;
  active?: boolean;
}

interface CollectionPageViewProps {
  breadcrumbs: BreadcrumbEntry[];
  eyebrow: string;
  title: string;
  description: string;
  imageUrl?: string | null;
  imageFit?: 'cover' | 'contain';
  products: CatalogCardProduct[];
  relatedLinksTitle?: string;
  relatedLinks?: RelatedLink[];
  tipsTitle?: string;
  tips?: string[];
  faqs?: FaqEntry[];
}

const FALLBACK_IMAGE = '/images/products/facial-kit-1.png';

export function CollectionPageView({
  breadcrumbs,
  eyebrow,
  title,
  description,
  imageUrl,
  imageFit = 'cover',
  products,
  relatedLinksTitle,
  relatedLinks = [],
  tipsTitle,
  tips = [],
  faqs = [],
}: CollectionPageViewProps) {
  return (
    <div className="min-h-screen bg-primary pb-20">
      {/* Top Breadcrumb Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 border-b border-border/40">
        <Breadcrumbs items={breadcrumbs} />
      </div>

      {/* Editorial Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
        <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-10">
          {imageUrl && (
            <div
              className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-border bg-white shrink-0 shadow-sm ${
                imageFit === 'contain' ? 'p-3' : ''
              }`}
            >
              <Image
                src={imageUrl}
                alt={title}
                fill
                sizes="112px"
                className={imageFit === 'contain' ? 'object-contain p-2' : 'object-cover'}
                priority
              />
            </div>
          )}

          <div className="max-w-3xl">
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-accent block mb-2">
              {eyebrow}
            </span>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-text-main font-normal tracking-tight">
                {title}
              </h1>
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted bg-secondary border border-border px-3 py-1 rounded-full">
                {products.length} {products.length === 1 ? 'Product' : 'Products'}
              </span>
            </div>
            <p className="text-sm sm:text-base text-text-muted font-light leading-relaxed mt-4">
              {description}
            </p>
          </div>
        </div>

        {/* Cross-aisle Pills for Internal Linking */}
        {relatedLinks.length > 0 && (
          <div className="mt-8 pt-6 border-t border-border/50">
            {relatedLinksTitle && (
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-text-muted mb-3">
                {relatedLinksTitle}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {relatedLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors border ${
                    link.active
                      ? 'bg-text-main text-white border-text-main'
                      : 'bg-white text-text-main border-border hover:border-accent hover:text-accent'
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Product Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        {products.length === 0 ? (
          <div className="bg-white border border-border rounded-3xl p-12 text-center max-w-xl mx-auto my-8">
            <Sparkles className="w-8 h-8 text-accent mx-auto mb-4" />
            <h2 className="font-serif text-2xl text-text-main mb-2">Products Coming Soon</h2>
            <p className="text-sm text-text-muted font-light mb-6">
              We are curating genuine products for this collection. Explore our full catalog in the meantime.
            </p>
            <Link
              href="/products"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-text-main text-white text-xs font-bold uppercase tracking-widest hover:bg-accent hover:text-brand-dark transition-colors"
            >
              <span>Shop All Products</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {products.map((product, index) => {
              const hasSale =
                typeof product.salePrice === 'number' &&
                product.salePrice > 0 &&
                product.salePrice < product.price;
              const effectivePrice = hasSale ? product.salePrice! : product.price;
              const discountPct = hasSale
                ? getDiscountPercent(product.price, product.salePrice!)
                : 0;
              const isOutOfStock = product.stockQuantity <= 0;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col h-full bg-white rounded-2xl border border-border/60 overflow-hidden hover:border-accent/40 hover:shadow-md transition-all duration-300"
                >
                  <Link
                    href={`/products/${product.slug}`}
                    className="relative aspect-[3/4] overflow-hidden bg-secondary block"
                  >
                    <Image
                      src={product.images?.[0] || FALLBACK_IMAGE}
                      alt={`${product.name} — ${product.brand}`}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                      priority={index < 4}
                    />
                    <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
                      {isOutOfStock ? (
                        <span className="bg-stone-800 text-white text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded">
                          Out of Stock
                        </span>
                      ) : hasSale && discountPct > 0 ? (
                        <span className="bg-brand-dark text-white text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded">
                          {discountPct}% OFF
                        </span>
                      ) : product.isFeatured ? (
                        <span className="bg-accent text-brand-dark text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded">
                          Bestseller
                        </span>
                      ) : null}
                    </div>
                  </Link>

                  <div className="p-3.5 sm:p-4 flex flex-col flex-1">
                    {product.brandSlug ? (
                      <Link
                        href={`/brands/${product.brandSlug}`}
                        className="text-[10px] font-bold uppercase tracking-widest text-accent hover:underline mb-1 truncate"
                      >
                        {product.brand}
                      </Link>
                    ) : (
                      <span className="text-[10px] font-bold uppercase tracking-widest text-accent mb-1 truncate">
                        {product.brand}
                      </span>
                    )}

                    <h2 className="text-sm font-medium text-text-main leading-snug line-clamp-2 mb-2 group-hover:text-accent transition-colors">
                      <Link href={`/products/${product.slug}`}>{product.name}</Link>
                    </h2>

                    {product.reviewCount > 0 && (
                      <div className="flex items-center gap-1.5 mb-2">
                        <StarRating rating={product.rating} size={12} />
                        <span className="text-[11px] text-text-muted">({product.reviewCount})</span>
                      </div>
                    )}

                    <div className="mt-auto pt-2 flex items-baseline gap-2">
                      <span className="text-sm sm:text-base font-bold text-text-main">
                        {formatPrice(effectivePrice)}
                      </span>
                      {hasSale && (
                        <span className="text-xs text-text-muted line-through">
                          {formatPrice(product.price)}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Optional Skincare / Buying Tips */}
      {tips.length > 0 && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-16">
          <div className="bg-white border border-border rounded-3xl p-7 sm:p-10">
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent block mb-2">
              Expert Guide
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-text-main mb-5 font-normal">
              {tipsTitle || `Quick Tips for ${title}`}
            </h2>
            <ul className="grid sm:grid-cols-2 gap-4">
              {tips.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 text-sm text-text-muted font-light leading-relaxed"
                >
                  <span className="w-6 h-6 rounded-full bg-secondary border border-border text-accent text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Optional SEO FAQ Accordion */}
      {faqs.length > 0 && (
        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 mt-16">
          <div className="text-center mb-8">
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent block mb-2">
              Common Questions
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-text-main font-normal">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <details
                key={idx}
                open={idx === 0}
                className="bg-white border border-border rounded-2xl overflow-hidden group"
              >
                <summary className="flex items-center justify-between p-5 text-left gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="text-sm sm:text-base font-semibold text-text-main">
                    {faq.question}
                  </span>
                  <ChevronDown
                    size={16}
                    className="text-text-muted shrink-0 transition-transform duration-300 group-open:rotate-180 group-open:text-accent"
                  />
                </summary>
                <div className="px-5 pb-5 pt-1 border-t border-border/40 text-sm text-text-muted font-light leading-relaxed">
                  {faq.answer}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
