import { createHash } from 'node:crypto';
import { createPublicClient } from '@/lib/supabase/public';
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGE,
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_FEE,
  absoluteUrl,
  truncateMeta,
} from '@/lib/seo';

export const revalidate = 3600;

function escapeXml(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface RawFeedRelation {
  name?: string | null;
}

interface RawFeedProduct {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  short_description?: string | null;
  price: number;
  sale_price?: number | null;
  stock_quantity?: number | null;
  images?: string[] | null;
  sku?: string | null;
  gtin?: string | null;
  brands?: RawFeedRelation | RawFeedRelation[] | null;
  categories?: RawFeedRelation | RawFeedRelation[] | null;
}

function buildMerchantItemId(product: { id: string; sku?: string | null; slug: string }): string {
  const raw = (product.sku?.trim() || product.slug.toUpperCase()).trim();
  if (raw.length <= 50) return raw;
  const hash = createHash('sha256').update(product.id || raw).digest('hex').slice(0, 8).toUpperCase();
  return `${raw.slice(0, 41).replace(/-+$/, '')}-${hash}`;
}

function unwrapName(rel?: RawFeedRelation | RawFeedRelation[] | null): string | null {
  if (!rel) return null;
  const item = Array.isArray(rel) ? rel[0] : rel;
  return item?.name?.trim() || null;
}

export async function GET() {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from('products')
    .select(
      'id, name, slug, description, short_description, price, sale_price, stock_quantity, images, sku, gtin, brands (name), categories (name)'
    )
    .eq('is_active', true)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('[MerchantFeed] Failed to load products:', error);
  }

  const products = (data || []) as RawFeedProduct[];

  const itemsXml = products
    .map((p) => {
      const link = absoluteUrl(`/products/${p.slug}`);
      const images = (Array.isArray(p.images) ? p.images : [])
        .filter((img): img is string => typeof img === 'string' && img.trim().length > 0 && !/\.(mp4|webm|ogg)$/i.test(img))
        .map((img) => absoluteUrl(img));
      const mainImage = images[0] || absoluteUrl(DEFAULT_OG_IMAGE);
      const extraImages = images.slice(1, 11);

      const brand = unwrapName(p.brands) || SITE_NAME;
      const category = unwrapName(p.categories) || 'Beauty & Personal Care';
      const regularPrice = Number(p.price) || 0;
      const hasSale =
        typeof p.sale_price === 'number' && p.sale_price > 0 && p.sale_price < regularPrice;
      const effectivePrice = hasSale ? p.sale_price! : regularPrice;
      const shippingCost = effectivePrice >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
      const availability = (p.stock_quantity ?? 0) > 0 ? 'in_stock' : 'out_of_stock';
      const itemId = buildMerchantItemId(p);
      const hasValidGtin = !!p.gtin && /^[0-9]{8,14}$/.test(p.gtin.trim());
      const desc =
        truncateMeta(p.short_description || p.description, 4900) ||
        `Buy genuine ${p.name} by ${brand} at ${SITE_NAME}. Fast delivery in Mumbai and across India.`;

      return `    <item>
      <g:id>${escapeXml(itemId)}</g:id>
      <g:title>${escapeXml(p.name.slice(0, 150))}</g:title>
      <g:description>${escapeXml(desc)}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(mainImage)}</g:image_link>
${extraImages.map((img) => `      <g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`).join('\n')}
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${regularPrice.toFixed(2)} INR</g:price>
${hasSale ? `      <g:sale_price>${p.sale_price!.toFixed(2)} INR</g:sale_price>` : ''}
      <g:brand>${escapeXml(brand)}</g:brand>
      <g:product_type>${escapeXml(category)}</g:product_type>
${
  hasValidGtin
    ? `      <g:gtin>${escapeXml(p.gtin!.trim())}</g:gtin>`
    : p.sku?.trim()
      ? `      <g:mpn>${escapeXml(p.sku.trim())}</g:mpn>\n      <g:identifier_exists>yes</g:identifier_exists>`
      : `      <g:identifier_exists>no</g:identifier_exists>`
}
      <g:shipping>
        <g:country>IN</g:country>
        <g:service>Standard Delivery</g:service>
        <g:price>${shippingCost.toFixed(2)} INR</g:price>
      </g:shipping>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${escapeXml(SITE_URL)}</link>
    <description>${escapeXml('100% genuine salon-grade skincare, facial kits, serums, face masks, and cosmetics delivered across Mumbai and all of India.')}</description>
${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
