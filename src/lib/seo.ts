import type { Metadata } from 'next';

const RAW_SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://beautylooksmumbai.in';
export const SITE_URL = RAW_SITE_URL.replace(/\/+$/, '');
export const SITE_NAME = 'Beauty Looks Mumbai';
export const SITE_ALTERNATE_NAMES = [
  'Beauty Looks',
  'BeautyLooks Mumbai',
  'beautylooksmumbai.in',
];
export const DEFAULT_OG_IMAGE = '/opengraph-image.png';
export const DEFAULT_OG_IMAGE_WIDTH = 1200;
export const DEFAULT_OG_IMAGE_HEIGHT = 630;
export const DEFAULT_LOGO_PATH = '/images/brand/logo.png';
export const STORE_EMAIL = 'hello@beautylooksmumbai.in';
export const STORE_PINCODE = process.env.SHIPROCKET_PICKUP_POSTCODE || '400080';
export const FREE_SHIPPING_THRESHOLD = 499;
export const FLAT_SHIPPING_FEE = 49;

export const NO_INDEX_METADATA: Pick<Metadata, 'robots'> = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
      'max-snippet': 0,
      'max-image-preview': 'none',
    },
  },
};

export function absoluteUrl(path = '/'): string {
  if (!path) return SITE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function stripHtml(input?: string | null): string {
  if (!input) return '';
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateMeta(input?: string | null, maxLength = 155): string {
  const clean = stripHtml(input);
  if (!clean) return '';
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

interface BuildPageMetadataInput {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  type?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
  keywords?: string[];
  noIndex?: boolean;
}

export function buildPageMetadata({
  title,
  description,
  path,
  image,
  type = 'website',
  publishedTime,
  modifiedTime,
  authors,
  keywords,
  noIndex = false,
}: BuildPageMetadataInput): Metadata {
  const canonicalUrl = absoluteUrl(path);
  const cleanDesc = truncateMeta(description, 160);
  const usingDefaultImage = !image;
  const ogImageUrl = absoluteUrl(image || DEFAULT_OG_IMAGE);
  const socialTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;

  return {
    title,
    description: cleanDesc,
    ...(keywords?.length ? { keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    ...(noIndex ? NO_INDEX_METADATA : {}),
    openGraph: {
      title: socialTitle,
      description: cleanDesc,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: 'en_IN',
      type,
      images: [
        {
          url: ogImageUrl,
          alt: socialTitle,
          ...(usingDefaultImage
            ? { width: DEFAULT_OG_IMAGE_WIDTH, height: DEFAULT_OG_IMAGE_HEIGHT }
            : {}),
        },
      ],
      ...(type === 'article' && publishedTime ? { publishedTime } : {}),
      ...(type === 'article' && modifiedTime ? { modifiedTime } : {}),
      ...(type === 'article' && authors?.length ? { authors } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description: cleanDesc,
      images: [ogImageUrl],
    },
  };
}

// ── JSON-LD Schema Builders ──

export interface OrganizationSchemaOptions {
  supportPhone?: string | null;
  streetAddress?: string | null;
  socialLinks?: Array<string | null | undefined>;
}

export function buildOrganizationJsonLd(input?: string | OrganizationSchemaOptions) {
  const options: OrganizationSchemaOptions =
    typeof input === 'string' ? { supportPhone: input } : input || {};
  const phoneDigits = options.supportPhone?.replace(/\D/g, '');
  const formattedPhone = phoneDigits ? `+${phoneDigits}` : undefined;
  const sameAs = (options.socialLinks || [])
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter((u) => /^https?:\/\//i.test(u));

  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: SITE_URL,
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl(DEFAULT_LOGO_PATH),
      width: 512,
      height: 512,
    },
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    description:
      '100% genuine salon-grade skincare, facial kits, serums, face masks, and cosmetics delivered across Mumbai and all of India.',
    email: STORE_EMAIL,
    ...(formattedPhone ? { telephone: formattedPhone } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    address: {
      '@type': 'PostalAddress',
      ...(options.streetAddress?.trim() ? { streetAddress: options.streetAddress.trim() } : {}),
      addressLocality: 'Mumbai',
      addressRegion: 'Maharashtra',
      postalCode: STORE_PINCODE,
      addressCountry: 'IN',
    },
    areaServed: [
      { '@type': 'City', name: 'Mumbai' },
      { '@type': 'Country', name: 'India' },
    ],
    ...(formattedPhone
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            telephone: formattedPhone,
            contactType: 'customer support',
            areaServed: 'IN',
            availableLanguage: ['English', 'Hindi'],
          },
        }
      : {}),
  };
}

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: SITE_URL,
    inLanguage: 'en-IN',
    publisher: {
      '@id': `${SITE_URL}/#organization`,
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/products?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export interface BreadcrumbEntry {
  name: string;
  path: string;
}

export function buildBreadcrumbJsonLd(items: BreadcrumbEntry[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export function normalizeFaqs(raw: unknown): FaqEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const q = (item as Record<string, unknown>).question;
      const a = (item as Record<string, unknown>).answer;
      if (typeof q !== 'string' || typeof a !== 'string') return null;
      const question = stripHtml(q);
      const answer = stripHtml(a);
      if (!question || !answer) return null;
      return { question, answer };
    })
    .filter((entry): entry is FaqEntry => entry !== null);
}

export function buildFaqJsonLd(faqs: FaqEntry[]) {
  if (!faqs.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: stripHtml(faq.question),
      acceptedAnswer: {
        '@type': 'Answer',
        text: stripHtml(faq.answer),
      },
    })),
  };
}

export interface ProductJsonLdInput {
  name: string;
  slug: string;
  description?: string | null;
  shortDescription?: string | null;
  images?: string[];
  price: number;
  salePrice?: number | null;
  stockQuantity: number;
  brand?: string | null;
  category?: string | null;
  sku?: string | null;
  gtin?: string | null;
  averageRating?: number;
  reviewCount?: number;
  reviews?: Array<{
    userName?: string | null;
    rating: number;
    comment?: string | null;
    createdAt?: string | null;
  }>;
}

export function buildProductJsonLd(product: ProductJsonLdInput) {
  const url = absoluteUrl(`/products/${product.slug}`);
  const effectivePrice =
    typeof product.salePrice === 'number' && product.salePrice > 0 && product.salePrice < product.price
      ? product.salePrice
      : product.price;
  const images = (product.images?.length ? product.images : [DEFAULT_OG_IMAGE]).map((img) =>
    absoluteUrl(img)
  );
  const shippingCost = effectivePrice >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
  const cleanDescription =
    truncateMeta(product.shortDescription || product.description, 300) ||
    `Buy genuine ${product.name} online at ${SITE_NAME}. Fast delivery in Mumbai and across India.`;

  const realReviews = (product.reviews || [])
    .filter((r) => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5)
    .slice(0, 5)
    .map((r) => ({
      '@type': 'Review',
      author: {
        '@type': 'Person',
        name: r.userName?.trim() || 'Verified Buyer',
      },
      ...(r.createdAt ? { datePublished: r.createdAt.split('T')[0] } : {}),
      ...(r.comment ? { reviewBody: stripHtml(r.comment) } : {}),
      reviewRating: {
        '@type': 'Rating',
        ratingValue: r.rating,
        bestRating: 5,
        worstRating: 1,
      },
    }));

  const hasReviews =
    typeof product.reviewCount === 'number' &&
    product.reviewCount > 0 &&
    typeof product.averageRating === 'number' &&
    product.averageRating > 0;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name: product.name,
    description: cleanDescription,
    image: images,
    sku: product.sku || product.slug.toUpperCase(),
    ...(product.gtin && /^[0-9]{8,14}$/.test(product.gtin) ? { gtin: product.gtin } : {}),
    ...(product.category ? { category: product.category } : {}),
    brand: {
      '@type': 'Brand',
      name: product.brand && product.brand !== 'Unknown' ? product.brand : SITE_NAME,
    },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'INR',
      price: Number(effectivePrice).toFixed(2),
      availability:
        product.stockQuantity > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@id': `${SITE_URL}/#organization`,
      },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: String(shippingCost),
          currency: 'INR',
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: 'IN',
        },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: {
            '@type': 'QuantitativeValue',
            minValue: 0,
            maxValue: 1,
            unitCode: 'DAY',
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: 1,
            maxValue: 10,
            unitCode: 'DAY',
          },
        },
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'IN',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 7,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
      },
    },
    ...(hasReviews
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: product.averageRating,
            reviewCount: product.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(realReviews.length ? { review: realReviews } : {}),
  };
}

export interface ArticleJsonLdInput {
  title: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  authorName?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
}

export function buildArticleJsonLd(article: ArticleJsonLdInput) {
  const url = absoluteUrl(`/blog/${article.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${url}#article`,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    headline: article.title,
    description: truncateMeta(article.description, 200),
    image: [absoluteUrl(article.image || DEFAULT_OG_IMAGE)],
    author: {
      '@type': 'Person',
      name: article.authorName?.trim() || `${SITE_NAME} Editorial Team`,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: {
        '@type': 'ImageObject',
        url: absoluteUrl(DEFAULT_LOGO_PATH),
      },
    },
    ...(article.publishedAt ? { datePublished: article.publishedAt } : {}),
    ...(article.updatedAt || article.publishedAt
      ? { dateModified: article.updatedAt || article.publishedAt }
      : {}),
    inLanguage: 'en-IN',
  };
}

export function buildCollectionPageJsonLd(input: {
  name: string;
  description: string;
  path: string;
}) {
  const url = absoluteUrl(input.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#collection`,
    name: input.name,
    description: truncateMeta(input.description, 200),
    url,
    isPartOf: {
      '@id': `${SITE_URL}/#website`,
    },
  };
}

export function buildItemListJsonLd(
  items: Array<{ name: string; path: string; image?: string | null }>,
  listName: string
) {
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: listName,
    numberOfItems: items.length,
    itemListElement: items.slice(0, 24).map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      url: absoluteUrl(item.path),
      ...(item.image ? { image: absoluteUrl(item.image) } : {}),
    })),
  };
}
