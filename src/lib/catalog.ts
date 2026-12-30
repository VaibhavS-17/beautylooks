export interface CatalogCardProduct {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  price: number;
  salePrice: number | null;
  images: string[];
  isFeatured: boolean;
  stockQuantity: number;
  skinType: string;
  brand: string;
  brandSlug: string | null;
  category: string;
  categorySlug: string | null;
  rating: number;
  reviewCount: number;
  badge: 'sale' | 'bestseller' | 'new';
}

interface RawRelation {
  name?: string | null;
  slug?: string | null;
}

interface RawReview {
  rating?: number | null;
}

export interface RawCatalogProduct {
  id: string;
  name: string;
  slug: string;
  short_description?: string | null;
  description?: string | null;
  price: number;
  sale_price?: number | null;
  images?: string[] | null;
  is_featured?: boolean | null;
  stock_quantity?: number | null;
  skin_type?: string | null;
  brands?: RawRelation | RawRelation[] | null;
  categories?: RawRelation | RawRelation[] | null;
  reviews?: RawReview[] | null;
}

function unwrapRelation(rel?: RawRelation | RawRelation[] | null): RawRelation | null {
  if (!rel) return null;
  return Array.isArray(rel) ? rel[0] || null : rel;
}

export function mapProductCard(p: RawCatalogProduct): CatalogCardProduct {
  const brandRel = unwrapRelation(p.brands);
  const categoryRel = unwrapRelation(p.categories);
  const revs = (p.reviews || []).filter(
    (r): r is { rating: number } => typeof r?.rating === 'number'
  );
  const reviewCount = revs.length;
  const rating =
    reviewCount > 0
      ? Math.round((revs.reduce((sum, r) => sum + r.rating, 0) / reviewCount) * 10) / 10
      : 0;
  const salePrice = typeof p.sale_price === 'number' ? p.sale_price : null;
  const isFeatured = Boolean(p.is_featured);

  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    shortDescription: p.short_description || null,
    price: p.price,
    salePrice,
    images: Array.isArray(p.images) ? p.images : [],
    isFeatured,
    stockQuantity: typeof p.stock_quantity === 'number' ? p.stock_quantity : 0,
    skinType: p.skin_type || 'all',
    brand: brandRel?.name || 'Beauty Looks Mumbai',
    brandSlug: brandRel?.slug || null,
    category: categoryRel?.name || 'Beauty',
    categorySlug: categoryRel?.slug || null,
    rating,
    reviewCount,
    badge: salePrice && salePrice < p.price ? 'sale' : isFeatured ? 'bestseller' : 'new',
  };
}

export const CATALOG_CARD_SELECT = `
  id,
  name,
  slug,
  short_description,
  description,
  price,
  sale_price,
  images,
  is_featured,
  stock_quantity,
  skin_type,
  brands (name, slug),
  categories (name, slug),
  reviews (rating)
`;
