'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, Clock, Calendar, User } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/Breadcrumbs';
import { formatPrice } from '@/lib/data';
import type { CatalogCardProduct } from '@/lib/catalog';

interface BlogDetailClientProps {
  post: any;
  relatedPosts: any[];
  relatedProducts?: CatalogCardProduct[];
}

const FALLBACK_PRODUCT_IMAGE = '/images/products/facial-kit-1.png';

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\[[^\]]+\]\((\/[^)\s]*|https?:\/\/[^)\s]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-semibold text-[#1A1A1A]">
          {token.slice(2, -2)}
        </strong>
      );
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        if (href.startsWith('/')) {
          nodes.push(
            <Link
              key={`${keyPrefix}-l-${partIdx++}`}
              href={href}
              className="font-medium text-[#9A7B2F] underline decoration-[#C9A94E]/60 underline-offset-2 hover:text-[#785b38] transition-colors"
            >
              {label}
            </Link>
          );
        } else {
          nodes.push(
            <a
              key={`${keyPrefix}-a-${partIdx++}`}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#9A7B2F] underline decoration-[#C9A94E]/60 underline-offset-2 hover:text-[#785b38] transition-colors"
            >
              {label}
            </a>
          );
        }
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderArticleBody(content: string): React.ReactNode[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${i}`} className="font-display font-medium text-lg sm:text-xl text-[#1A1A1A] pt-3">
          {renderInlineMarkdown(line.slice(4), `h3-${i}`)}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={`h2-${i}`} className="font-display font-semibold text-xl sm:text-2xl text-[#1A1A1A] pt-5 border-t border-[#EFECE6]/70">
          {renderInlineMarkdown(line.slice(3), `h2-${i}`)}
        </h2>
      );
      i++;
      continue;
    }

    if (/^-\s+/.test(line)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^-\s+/.test(cur)) {
          items.push(cur.replace(/^-\s+/, ''));
          i++;
        } else {
          break;
        }
      }
      elements.push(
        <ul key={`ul-${start}`} className="list-disc pl-5 space-y-2 marker:text-[#9A7B2F]">
          {items.map((item, idx) => (
            <li key={`ul-${start}-${idx}`}>{renderInlineMarkdown(item, `ul-${start}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^\d+\.\s+/.test(cur)) {
          items.push(cur.replace(/^\d+\.\s+/, ''));
          i++;
        } else {
          break;
        }
      }
      elements.push(
        <ol key={`ol-${start}`} className="list-decimal pl-5 space-y-2 marker:text-[#9A7B2F] marker:font-medium">
          {items.map((item, idx) => (
            <li key={`ol-${start}-${idx}`}>{renderInlineMarkdown(item, `ol-${start}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [line];
    const start = i;
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || next.startsWith('#') || /^-\s+/.test(next) || /^\d+\.\s+/.test(next)) break;
      paraLines.push(next);
      i++;
    }
    elements.push(
      <p key={`p-${start}`}>{renderInlineMarkdown(paraLines.join(' '), `p-${start}`)}</p>
    );
  }

  return elements;
}

export default function BlogDetailClient({
  post,
  relatedPosts,
  relatedProducts = [],
}: BlogDetailClientProps) {
  if (!post) {
    return (
      <div className="w-full min-h-screen bg-[#FCFBF9] flex flex-col items-center justify-center text-center px-4 py-20">
        <h2 className="font-display text-2xl text-[#9A7B2F] mb-4">Article Not Found</h2>
        <p className="text-sm text-[#5C554D] max-w-sm mb-6 font-light">
          The blog guide you are looking for does not exist or has been removed from our archives.
        </p>
        <Link href="/blog" className="btn-gold text-xs">
          Back to Blog
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[#FCFBF9] pt-6 pb-24 text-left">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumbs */}
        <Breadcrumbs
          className="mb-8"
          items={[
            { name: 'Home', path: '/' },
            { name: 'Blog', path: '/blog' },
            { name: post.title, path: `/blog/${post.slug}` },
          ]}
        />

        {/* Action Bar */}
        <div className="mb-8">
          <Link
            href="/blog"
            className="inline-flex items-center space-x-2 text-xs text-[#5C554D] hover:text-[#9A7B2F] transition-colors"
          >
            <ArrowLeft size={12} />
            <span>Back to Blog Listing</span>
          </Link>
        </div>

        {/* Article Header */}
        <div className="space-y-4 mb-8">
          <h1 className="font-display text-3xl sm:text-4xl md:text-3xl md:text-5xl font-semibold text-[#1A1A1A] leading-tight">
            {post.title}
          </h1>

          {/* Meta */}
          <div className="flex flex-wrap gap-4 items-center text-xs text-[#8A8177] pt-2 border-b border-[#EFECE6] pb-6">
            <div className="flex items-center space-x-1.5">
              <User size={14} className="text-[#9A7B2F]" />
              <span>By {post.authorName}</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <Calendar size={14} className="text-[#9A7B2F]" />
              <span>{post.publishedAt}</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <Clock size={14} className="text-[#9A7B2F]" />
              <span>{post.readTime} min read</span>
            </div>
          </div>
        </div>

        {/* Cover Image */}
        <div className="relative h-64 sm:h-96 w-full rounded-2xl overflow-hidden bg-neutral-900 border border-[#EFECE6] mb-10 shadow-sm">
          {post.coverImage ? (
            <Image
              src={post.coverImage}
              alt={post.title}
              fill
              sizes="(max-width: 896px) 100vw, 896px"
              className="object-cover"
              priority
            />
          ) : (
            <>
              <div className="absolute inset-0 bg-gradient-to-tr from-[#722F37] to-[#C9A94E] opacity-30" />
              <div className="absolute inset-0 flex items-center justify-center text-4xl md:text-6xl font-bold font-display text-white/5 select-none uppercase tracking-widest">
                skincare
              </div>
            </>
          )}
        </div>

        {/* Article Content */}
        <article className="text-[#5C554D] text-sm sm:text-base leading-relaxed font-light space-y-5">
          {post.excerpt && (
            <p className="font-medium text-[#1A1A1A] text-base sm:text-lg italic border-l-2 border-[#C9A94E] pl-4">
              {post.excerpt}
            </p>
          )}
          {post.content ? renderArticleBody(post.content) : null}
        </article>

        {/* Auto-linked Related Products */}
        {relatedProducts.length > 0 && (
          <section className="space-y-6 text-left my-14 pt-10 border-t border-[#EFECE6]">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9A7B2F] block mb-1">
                  Shop This Guide
                </span>
                <h2 className="font-display text-2xl font-semibold text-[#1A1A1A]">
                  Recommended Products
                </h2>
              </div>
              <Link
                href="/products"
                className="text-xs font-semibold uppercase tracking-widest text-[#9A7B2F] hover:underline"
              >
                View All Products
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {relatedProducts.map((product) => {
                const hasSale =
                  typeof product.salePrice === 'number' &&
                  product.salePrice > 0 &&
                  product.salePrice < product.price;
                const effectivePrice = hasSale ? product.salePrice! : product.price;

                return (
                  <Link
                    key={product.id}
                    href={`/products/${product.slug}`}
                    className="group bg-white rounded-2xl border border-[#EFECE6] overflow-hidden hover:border-[#C9A94E] hover:shadow-md transition-all flex flex-col"
                  >
                    <div className="relative aspect-[3/4] bg-[#F7F4EF] overflow-hidden">
                      <Image
                        src={product.images?.[0] || FALLBACK_PRODUCT_IMAGE}
                        alt={`${product.name} — ${product.brand}`}
                        fill
                        sizes="(max-width: 640px) 50vw, 220px"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <div className="p-3 flex flex-col flex-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A7B2F] truncate">
                        {product.brand}
                      </span>
                      <h3 className="text-xs sm:text-sm font-medium text-[#1A1A1A] line-clamp-2 mt-0.5 group-hover:text-[#9A7B2F] transition-colors">
                        {product.name}
                      </h3>
                      <div className="mt-auto pt-2 flex items-baseline gap-1.5">
                        <span className="text-sm font-bold text-[#1A1A1A]">
                          {formatPrice(effectivePrice)}
                        </span>
                        {hasSale && (
                          <span className="text-[11px] text-[#8A8177] line-through">
                            {formatPrice(product.price)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Divider */}
        <div className="border-t border-[#EFECE6] my-16" />

        {/* Related Articles */}
        {relatedPosts.length > 0 && (
          <div className="space-y-6 text-left">
            <h3 className="font-display text-xl font-semibold text-[#1A1A1A]">
              Related Guides
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {relatedPosts.map((r) => (
                <Link
                  href={`/blog/${r.slug}`}
                  key={r.id}
                  className="glass-card p-6 border border-[#EFECE6] bg-white hover:border-[#C9A94E25] block group transition-all duration-300 shadow-sm"
                >
                  <div className="flex justify-between text-[10px] text-[#8A8177] uppercase tracking-wider mb-2">
                    <span>{r.publishedAt}</span>
                    <span>{r.readTime} min read</span>
                  </div>
                  <h4 className="font-display font-medium text-base text-[#1A1A1A] group-hover:text-[#9A7B2F] line-clamp-1 transition-colors">
                    {r.title}
                  </h4>
                  <p className="text-xs text-[#706A60] line-clamp-2 mt-2 font-light leading-relaxed">
                    {r.excerpt}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
