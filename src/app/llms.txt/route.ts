import { createPublicClient } from '@/lib/supabase/public';
import {
  SITE_URL,
  SITE_NAME,
  STORE_EMAIL,
  STORE_PINCODE,
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_FEE,
} from '@/lib/seo';
import { SKIN_TYPES } from '@/lib/skin-types';

export const revalidate = 3600;

export async function GET() {
  const supabase = createPublicClient();

  const [
    { data: categories },
    { data: brands },
    { data: products },
    { data: blogs },
  ] = await Promise.all([
    supabase.from('categories').select('name, slug, description').order('name'),
    supabase.from('brands').select('name, slug').order('name'),
    supabase
      .from('products')
      .select('name, slug, price, sale_price, short_description, stock_quantity')
      .eq('is_active', true)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('blog_posts')
      .select('title, slug, excerpt')
      .eq('is_published', true)
      .order('published_at', { ascending: false })
      .limit(20),
  ]);

  const lines: string[] = [
    `# ${SITE_NAME}`,
    '',
    `> Simple • Genuine • Affordable. Mumbai-based online beauty marketplace (pincode ${STORE_PINCODE}) delivering 100% authentic salon-grade facial kits, serums, face masks, cleansers, and cosmetics across Mumbai and all of India.`,
    '',
    '## Store Facts',
    `- Website: ${SITE_URL}`,
    `- Contact Email: ${STORE_EMAIL}`,
    `- Warehouse Location: Mumbai, Maharashtra ${STORE_PINCODE}, India`,
    `- Shipping: Free standard shipping on orders above ₹${FREE_SHIPPING_THRESHOLD} (otherwise ₹${FLAT_SHIPPING_FEE}). Mumbai, Navi Mumbai & Thane: 1–4 days (subject to availability and other factors). Pan-India: 6–10 days.`,
    '- Returns: 7-day returns for unopened, unused items in original packaging; free replacement/refund for damaged or wrong deliveries reported within 48 hours.',
    '- Authenticity: 100% genuine stock sourced directly from official distributors.',
    '',
    '## Key Pages',
    `- [Home](${SITE_URL}/)`,
    `- [Shop All Products](${SITE_URL}/products)`,
    `- [Categories](${SITE_URL}/categories)`,
    `- [Brands](${SITE_URL}/brands)`,
    `- [Shop by Skin Type](${SITE_URL}/skin-type)`,
    `- [Skincare Guides & Blog](${SITE_URL}/blog)`,
    `- [FAQ](${SITE_URL}/faq)`,
    `- [Shipping Policy](${SITE_URL}/shipping)`,
    `- [Returns & Refunds](${SITE_URL}/returns)`,
    `- [About Us](${SITE_URL}/about)`,
    `- [Contact Us](${SITE_URL}/contact)`,
    `- [Google Merchant Product Feed](${SITE_URL}/feeds/google-merchant.xml)`,
    '',
  ];

  if (categories?.length) {
    lines.push('## Categories');
    for (const c of categories) {
      const note = c.description ? `: ${c.description}` : '';
      lines.push(`- [${c.name}](${SITE_URL}/categories/${c.slug})${note}`);
    }
    lines.push('');
  }

  if (brands?.length) {
    lines.push('## Brands');
    for (const b of brands) {
      lines.push(`- [${b.name}](${SITE_URL}/brands/${b.slug})`);
    }
    lines.push('');
  }

  lines.push('## Shop by Skin Type');
  for (const s of SKIN_TYPES) {
    lines.push(`- [${s.name}](${SITE_URL}/skin-type/${s.slug}): ${s.headline}`);
  }
  lines.push('');

  if (products?.length) {
    lines.push('## Featured & Active Products');
    for (const p of products) {
      const price =
        typeof p.sale_price === 'number' && p.sale_price > 0 && p.sale_price < p.price
          ? p.sale_price
          : p.price;
      const stock = (p.stock_quantity ?? 0) > 0 ? 'In Stock' : 'Out of Stock';
      const summary = p.short_description ? ` — ${p.short_description}` : '';
      lines.push(`- [${p.name}](${SITE_URL}/products/${p.slug}) (₹${price}, ${stock})${summary}`);
    }
    lines.push('');
  }

  if (blogs?.length) {
    lines.push('## Skincare Guides & Articles');
    for (const b of blogs) {
      const summary = b.excerpt ? `: ${b.excerpt}` : '';
      lines.push(`- [${b.title}](${SITE_URL}/blog/${b.slug})${summary}`);
    }
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
