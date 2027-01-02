'use server';
import { SupabaseClient } from '@supabase/supabase-js';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { processRestockNotifications, sendOrderStatusEmail } from '@/lib/emailService';
// WhatsApp automation temporarily disabled — re-enable later
// import { notifyOrderStatusChange, notifyRestockWhatsApp } from '@/lib/whatsapp/service';
import {
  ORDER_STATUSES,
  canTransitionOrderStatus,
  shouldRestoreStockOnTransition,
  type OrderStatus,
} from '@/lib/orderStatus';

// Helper to verify admin role
async function verifyAdmin(supabase: SupabaseClient) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Please sign in again.', verified: false };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return { error: 'You need admin access for this action.', verified: false };
  }

  return { verified: true, userId: user.id };
}

const uuidSchema = z.string().uuid('Invalid ID format.');

// ---------------------------------------------------------------------------
// PRODUCTS ACTIONS
// ---------------------------------------------------------------------------

const optionalTrimmed = (val: FormDataEntryValue | null) => {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const safeRelativeOrHttpUrl = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || (/^(\/|https?:\/\/)/i.test(v) && !v.startsWith('//')),
    'URL must start with https://, http://, or /'
  );

const safeHttpUrl = z
  .string()
  .trim()
  .refine((v) => v === '' || /^https?:\/\//i.test(v), 'URL must start with https:// or http://');

const gtinSchema = z
  .string()
  .regex(/^[0-9]{8,14}$/, 'Barcode (GTIN/EAN) must be 8 to 14 digits.')
  .nullable()
  .optional();

function parseStringArrayJson(input?: string | null): string[] {
  if (!input) return [];
  try {
    const parsed = JSON.parse(input);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((v) => (typeof v === 'string' ? v.trim() : ''));
  } catch {
    return [];
  }
}

function parseFaqArrayJson(input?: string | null): Array<{ question: string; answer: string }> {
  if (!input) return [];
  try {
    const parsed = JSON.parse(input);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (f: Record<string, unknown>) =>
          typeof f?.question === 'string' &&
          f.question.trim() &&
          typeof f?.answer === 'string' &&
          f.answer.trim()
      )
      .map((f: Record<string, unknown>) => ({
        question: (f.question as string).trim(),
        answer: (f.answer as string).trim(),
      }));
  } catch {
    return [];
  }
}

const productSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().min(1, 'Description is required'),
  shortDescription: z.string().optional(),
  price: z.coerce.number().min(0, 'Price must be positive'),
  salePrice: z.coerce.number().min(0).optional().nullable(),
  categoryId: z.string().nullable().optional(),
  brandId: z.string().nullable().optional(),
  skinType: z.string().default('all'),
  stockQuantity: z.coerce.number().int().min(0).default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  imagesInput: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  faqsInput: z.string().nullable().optional(),
  metaTitle: z.string().max(120).nullable().optional(),
  metaDescription: z.string().max(320).nullable().optional(),
  sku: z.string().max(80).nullable().optional(),
  gtin: gtinSchema,
  hsnCode: z
    .string()
    .trim()
    .max(8, 'HSN code must be 8 characters or fewer')
    .regex(/^[0-9A-Za-z]*$/, 'HSN code must be alphanumeric')
    .nullable()
    .optional(),
  gstRate: z
    .preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().finite().min(0, 'GST rate must be between 0 and 28').max(28, 'GST rate must be between 0 and 28').nullable()
    )
    .optional(),
  imageAltsInput: z.string().nullable().optional(),
  ingredients: z.string().nullable().optional(),
  howToUse: z.string().nullable().optional(),
  benefits: z.string().nullable().optional(),
});

export async function createProduct(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const raw = {
    name: formData.get('name'),
    description: formData.get('description'),
    shortDescription: formData.get('shortDescription') || '',
    price: formData.get('price'),
    salePrice: formData.get('salePrice') || null,
    categoryId: formData.get('categoryId') || null,
    brandId: formData.get('brandId') || null,
    skinType: formData.get('skinType') || 'all',
    stockQuantity: formData.get('stockQuantity') || '0',
    isFeatured: formData.get('isFeatured') === 'true',
    isActive: formData.get('isActive') === 'true',
    imagesInput: formData.get('images'),
    image: formData.get('image'),
    faqsInput: formData.get('faqs') || '',
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
    sku: optionalTrimmed(formData.get('sku')),
    gtin: optionalTrimmed(formData.get('gtin')),
    hsnCode: optionalTrimmed(formData.get('hsnCode')),
    gstRate: optionalTrimmed(formData.get('gstRate')),
    imageAltsInput: formData.get('imageAlts') as string | null,
    ingredients: optionalTrimmed(formData.get('ingredients')),
    howToUse: optionalTrimmed(formData.get('howToUse')),
    benefits: optionalTrimmed(formData.get('benefits')),
  };

  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid product data' };
  }
  const data = parsed.data;

  let images: string[] = ['/images/products/facial-kit-1.png'];
  const inputToParse = data.imagesInput || data.image;
  if (inputToParse) {
    try {
      images = JSON.parse(inputToParse);
      if (!Array.isArray(images) || images.length === 0) {
        images = [inputToParse];
      }
    } catch {
      images = [inputToParse];
    }
  }

  const slug = data.name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  // Parse FAQs & Image Alt Texts
  const faqs = parseFaqArrayJson(data.faqsInput);
  const imageAlts = parseStringArrayJson(data.imageAltsInput);

  try {
    const { error } = await supabase.from('products').insert({
      name: data.name,
      slug,
      description: data.description,
      short_description: data.shortDescription,
      price: data.price,
      sale_price: data.salePrice,
      category_id: data.categoryId,
      brand_id: data.brandId,
      skin_type: data.skinType,
      stock_quantity: data.stockQuantity,
      is_featured: data.isFeatured,
      is_active: data.isActive,
      images,
      faqs,
      meta_title: data.metaTitle ?? null,
      meta_description: data.metaDescription ?? null,
      sku: data.sku ?? null,
      gtin: data.gtin ?? null,
      hsn_code: data.hsnCode ? data.hsnCode.toUpperCase() : null,
      gst_rate: data.gstRate ?? null,
      image_alts: imageAlts,
      ingredients: data.ingredients ?? null,
      how_to_use: data.howToUse ?? null,
      benefits: data.benefits ?? null,
    });

    if (error) {
      if (error.code === '23505') return { error: 'A product with a similar name already exists. Please use a slightly different name.' };
      console.error('Create product error:', error);
      return { error: 'An unexpected error occurred. Please try again.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/products');
    revalidatePath('/products');
    revalidatePath(`/products/${slug}`);
    revalidatePath('/categories', 'layout');
    revalidatePath('/brands', 'layout');
    revalidatePath('/skin-type', 'layout');
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Create product exception:', err);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function updateProduct(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const id = formData.get('id') as string;
  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) return { error: 'Invalid product ID' };

  const raw = {
    name: formData.get('name'),
    description: formData.get('description'),
    shortDescription: formData.get('shortDescription') || '',
    price: formData.get('price'),
    salePrice: formData.get('salePrice') || null,
    categoryId: formData.get('categoryId') || null,
    brandId: formData.get('brandId') || null,
    skinType: formData.get('skinType') || 'all',
    stockQuantity: formData.get('stockQuantity') || '0',
    isFeatured: formData.get('isFeatured') === 'true',
    isActive: formData.get('isActive') === 'true',
    imagesInput: formData.get('images'),
    faqsInput: formData.get('faqs') || '',
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
    sku: optionalTrimmed(formData.get('sku')),
    gtin: optionalTrimmed(formData.get('gtin')),
    hsnCode: optionalTrimmed(formData.get('hsnCode')),
    gstRate: optionalTrimmed(formData.get('gstRate')),
    imageAltsInput: formData.get('imageAlts') as string | null,
    ingredients: optionalTrimmed(formData.get('ingredients')),
    howToUse: optionalTrimmed(formData.get('howToUse')),
    benefits: optionalTrimmed(formData.get('benefits')),
  };

  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid product data' };
  }
  const data = parsed.data;

  const slug = data.name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    // ── Fetch old stock to detect restock transition (0 → N) ──
    const { data: oldProduct } = await supabase
      .from('products')
      .select('stock_quantity, images')
      .eq('id', idParsed.data)
      .single();

    const updateData: Record<string, unknown> = {
      name: data.name,
      slug,
      description: data.description,
      short_description: data.shortDescription,
      price: data.price,
      sale_price: data.salePrice,
      category_id: data.categoryId,
      brand_id: data.brandId,
      skin_type: data.skinType,
      stock_quantity: data.stockQuantity,
      is_featured: data.isFeatured,
      is_active: data.isActive,
      meta_title: data.metaTitle ?? null,
      meta_description: data.metaDescription ?? null,
      sku: data.sku ?? null,
      gtin: data.gtin ?? null,
      hsn_code: data.hsnCode ? data.hsnCode.toUpperCase() : null,
      gst_rate: data.gstRate ?? null,
      ingredients: data.ingredients ?? null,
      how_to_use: data.howToUse ?? null,
      benefits: data.benefits ?? null,
      updated_at: new Date().toISOString(),
    };

    if (data.imageAltsInput !== null && data.imageAltsInput !== undefined) {
      updateData.image_alts = parseStringArrayJson(data.imageAltsInput);
    }

    if (data.imagesInput) {
      try {
        const pImgs = JSON.parse(data.imagesInput);
        updateData.images = Array.isArray(pImgs) ? pImgs : [data.imagesInput];
      } catch {
        updateData.images = [data.imagesInput];
      }
    }

    // Parse FAQs
    updateData.faqs = parseFaqArrayJson(data.faqsInput);

    const { error } = await supabase.from('products').update(updateData).eq('id', idParsed.data);

    if (error) {
      if (error.code === '23505') return { error: 'A product with a similar name already exists. Please use a slightly different name.' };
      console.error('Update product error:', error);
      return { error: 'An unexpected error occurred. Please try again.' };
    }

    // ── Restock Trigger: fire email notifications asynchronously ──
    if (
      oldProduct &&
      oldProduct.stock_quantity === 0 &&
      data.stockQuantity > 0
    ) {
      const productImages = updateData.images || oldProduct.images || [];
      await processRestockNotifications(idParsed.data, {
        name: data.name,
        slug,
        price: data.price,
        salePrice: data.salePrice ?? null,
        images: productImages,
      }).catch((err) =>
        console.error('[Restock] Failed to process notifications:', err)
      );

      // WhatsApp automation temporarily disabled — re-enable later
      // await notifyRestockWhatsApp(idParsed.data, {
      //   name: data.name,
      //   slug,
      //   price: data.price,
      //   salePrice: data.salePrice ?? null,
      // }).catch((err) =>
      //   console.error('[Restock] Failed to process WhatsApp notifications:', err)
      // );
    }

    revalidatePath('/admin');
    revalidatePath('/admin/products');
    revalidatePath('/products');
    revalidatePath(`/products/${slug}`);
    revalidatePath('/categories', 'layout');
    revalidatePath('/brands', 'layout');
    revalidatePath('/skin-type', 'layout');
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Update product exception:', err);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function deleteProductAdmin(productId: string) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const parsed = uuidSchema.safeParse(productId);
  if (!parsed.success) return { error: 'Invalid product ID' };

  try {
    const { error } = await supabase.from('products').update({ is_active: false }).eq('id', parsed.data);
    if (error) {
      console.error('Delete product error:', error);
      return { error: 'An unexpected error occurred. Please try again.' };
    }

    revalidatePath('/admin');
    revalidatePath('/products');
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Delete product exception:', err);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

// ---------------------------------------------------------------------------
// BRANDS ACTIONS
// ---------------------------------------------------------------------------

  const brandSchema = z.object({
  name: z.string().min(1, 'Brand name is required'),
  logoUrl: safeRelativeOrHttpUrl.nullable().optional(),
  description: z.string().nullable().optional(),
  metaTitle: z.string().max(120).nullable().optional(),
  metaDescription: z.string().max(320).nullable().optional(),
});

export async function createBrand(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const raw = {
    name: formData.get('name'),
    logoUrl: formData.get('logoUrl') || null,
    description: optionalTrimmed(formData.get('description')),
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
  };
  const parsed = brandSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { name, logoUrl, description, metaTitle, metaDescription } = parsed.data;

  const slug = name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    const { error } = await supabase.from('brands').insert({
      name,
      slug,
      logo_url: logoUrl,
      description: description ?? null,
      meta_title: metaTitle ?? null,
      meta_description: metaDescription ?? null,
    });
    if (error) {
      console.error('Create brand error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/brands');
    revalidatePath('/products');
    revalidatePath('/brands');
    revalidatePath(`/brands/${slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Create brand exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function updateBrand(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const id = formData.get('id') as string;
  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) return { error: 'Invalid ID' };

  const raw = {
    name: formData.get('name'),
    logoUrl: formData.get('logoUrl'),
    description: optionalTrimmed(formData.get('description')),
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
  };
  const parsed = brandSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { name, logoUrl, description, metaTitle, metaDescription } = parsed.data;

  const slug = name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    const updateData: Record<string, unknown> = {
      name,
      slug,
      description: description ?? null,
      meta_title: metaTitle ?? null,
      meta_description: metaDescription ?? null,
    };
    if (logoUrl !== undefined) updateData.logo_url = logoUrl || null;

    const { error } = await supabase.from('brands').update(updateData).eq('id', idParsed.data);
    if (error) {
      console.error('Update brand error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/brands');
    revalidatePath('/products');
    revalidatePath('/brands');
    revalidatePath(`/brands/${slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Update brand exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteBrand(brandId: string) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const idParsed = uuidSchema.safeParse(brandId);
  if (!idParsed.success) return { error: 'Invalid ID' };

  try {
    await supabase.from('products').update({ brand_id: null }).eq('brand_id', idParsed.data);
    const { error } = await supabase.from('brands').delete().eq('id', idParsed.data);

    if (error) {
      console.error('Delete brand error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/brands');
    revalidatePath('/products');
    revalidatePath('/');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Delete brand exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

// ---------------------------------------------------------------------------
// CATEGORIES ACTIONS
// ---------------------------------------------------------------------------

const categorySchema = z.object({
  name: z.string().min(1, 'Category name is required'),
  description: z.string().nullable().optional(),
  imageUrl: safeRelativeOrHttpUrl.nullable().optional(),
  seoIntro: z.string().nullable().optional(),
  metaTitle: z.string().max(120).nullable().optional(),
  metaDescription: z.string().max(320).nullable().optional(),
});

export async function createCategory(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const raw = {
    name: formData.get('name'),
    description: formData.get('description') || null,
    imageUrl: formData.get('imageUrl') || null,
    seoIntro: optionalTrimmed(formData.get('seoIntro')),
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
  };
  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { name, description, imageUrl, seoIntro, metaTitle, metaDescription } = parsed.data;

  const slug = name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    const { error } = await supabase.from('categories').insert({
      name,
      slug,
      description,
      image_url: imageUrl,
      seo_intro: seoIntro ?? null,
      meta_title: metaTitle ?? null,
      meta_description: metaDescription ?? null,
    });
    if (error) {
      console.error('Create category error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/categories');
    revalidatePath('/products');
    revalidatePath('/categories');
    revalidatePath(`/categories/${slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Create category exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function updateCategory(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const id = formData.get('id') as string;
  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) return { error: 'Invalid ID' };

  const raw = {
    name: formData.get('name'),
    description: formData.get('description') || null,
    imageUrl: formData.get('imageUrl'),
    seoIntro: optionalTrimmed(formData.get('seoIntro')),
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
  };
  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { name, description, imageUrl, seoIntro, metaTitle, metaDescription } = parsed.data;

  const slug = name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    const updateData: Record<string, unknown> = {
      name,
      slug,
      description,
      seo_intro: seoIntro ?? null,
      meta_title: metaTitle ?? null,
      meta_description: metaDescription ?? null,
    };
    if (imageUrl !== undefined) updateData.image_url = imageUrl || null;

    const { error } = await supabase.from('categories').update(updateData).eq('id', idParsed.data);
    if (error) {
      console.error('Update category error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/categories');
    revalidatePath('/products');
    revalidatePath('/categories');
    revalidatePath(`/categories/${slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Update category exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteCategory(categoryId: string) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const idParsed = uuidSchema.safeParse(categoryId);
  if (!idParsed.success) return { error: 'Invalid ID' };

  try {
    await supabase.from('products').update({ category_id: null }).eq('category_id', idParsed.data);
    const { error } = await supabase.from('categories').delete().eq('id', idParsed.data);

    if (error) {
      console.error('Delete category error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/categories');
    revalidatePath('/products');
    revalidatePath('/');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Delete category exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

// ---------------------------------------------------------------------------
// BLOGS ACTIONS
// ---------------------------------------------------------------------------

const blogSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  content: z.string().min(1, 'Content is required'),
  excerpt: z.string().nullable().optional(),
  coverImage: safeRelativeOrHttpUrl.nullable().optional(),
  isPublished: z.boolean().default(false),
  metaTitle: z.string().max(120).nullable().optional(),
  metaDescription: z.string().max(320).nullable().optional(),
  primaryKeyword: z.string().max(100).nullable().optional(),
  relatedCategorySlug: z.string().max(100).nullable().optional(),
});

export async function createBlog(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const raw = {
    title: formData.get('title'),
    content: formData.get('content'),
    excerpt: formData.get('excerpt') || null,
    coverImage: formData.get('coverImage') || null,
    isPublished: formData.get('isPublished') === 'true',
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
    primaryKeyword: optionalTrimmed(formData.get('primaryKeyword')),
    relatedCategorySlug: optionalTrimmed(formData.get('relatedCategorySlug')),
  };
  const parsed = blogSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const data = parsed.data;

  const slug = data.title.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    const { error } = await supabase.from('blog_posts').insert({
      title: data.title,
      slug,
      content: data.content,
      excerpt: data.excerpt,
      cover_image: data.coverImage,
      author_id: authCheck.userId,
      is_published: data.isPublished,
      published_at: data.isPublished ? new Date().toISOString() : null,
      meta_title: data.metaTitle ?? null,
      meta_description: data.metaDescription ?? null,
      primary_keyword: data.primaryKeyword ?? null,
      related_category_slug: data.relatedCategorySlug ?? null,
    });

    if (error) {
      console.error('Create blog error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/blogs');
    revalidatePath('/blog');
    revalidatePath(`/blog/${slug}`);
    revalidatePath('/sitemap.xml');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Create blog exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function updateBlog(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const id = formData.get('id') as string;
  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) return { error: 'Invalid ID' };

  const raw = {
    title: formData.get('title'),
    content: formData.get('content'),
    excerpt: formData.get('excerpt') || null,
    coverImage: formData.get('coverImage'),
    isPublished: formData.get('isPublished') === 'true',
    metaTitle: optionalTrimmed(formData.get('metaTitle')),
    metaDescription: optionalTrimmed(formData.get('metaDescription')),
    primaryKeyword: optionalTrimmed(formData.get('primaryKeyword')),
    relatedCategorySlug: optionalTrimmed(formData.get('relatedCategorySlug')),
  };
  const parsed = blogSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const data = parsed.data;

  const slug = data.title.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

  try {
    const updateData: Record<string, unknown> = {
      title: data.title,
      slug,
      content: data.content,
      excerpt: data.excerpt,
      is_published: data.isPublished,
      published_at: data.isPublished ? new Date().toISOString() : null,
      meta_title: data.metaTitle ?? null,
      meta_description: data.metaDescription ?? null,
      primary_keyword: data.primaryKeyword ?? null,
      related_category_slug: data.relatedCategorySlug ?? null,
      updated_at: new Date().toISOString(),
    };
    if (data.coverImage !== undefined) updateData.cover_image = data.coverImage || null;

    const { error } = await supabase.from('blog_posts').update(updateData).eq('id', idParsed.data);
    if (error) {
      console.error('Update blog error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/blogs');
    revalidatePath('/blog');
    revalidatePath(`/blog/${slug}`);
    revalidatePath('/sitemap.xml');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Update blog exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteBlog(blogId: string) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const idParsed = uuidSchema.safeParse(blogId);
  if (!idParsed.success) return { error: 'Invalid ID' };

  try {
    const { error } = await supabase.from('blog_posts').delete().eq('id', idParsed.data);
    if (error) {
      console.error('Delete blog error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/blogs');
    revalidatePath('/blog');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Delete blog exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

// ---------------------------------------------------------------------------
// SITE SETTINGS ACTIONS
// ---------------------------------------------------------------------------

const siteSettingsSchema = z.object({
  heroTitle: z.string().min(1, 'Hero Title is required'),
  heroSubtitle: z.string().min(1, 'Hero Subtitle is required'),
  heroDescription: z.string().min(1, 'Hero Description is required'),
  heroImageUrl: safeRelativeOrHttpUrl.optional(),
  heroMobileImageUrl: safeRelativeOrHttpUrl.optional(),
  heroVideoUrl: safeRelativeOrHttpUrl.optional(),
  heroButtonText: z.string().optional(),
  heroButtonLink: safeRelativeOrHttpUrl.optional(),
  commonFaqs: z.string().optional(),
  socialInstagram: safeHttpUrl.nullable().optional(),
  socialFacebook: safeHttpUrl.nullable().optional(),
  socialYoutube: safeHttpUrl.nullable().optional(),
  businessAddress: z.string().nullable().optional(),
  businessPhone: z.string().nullable().optional(),
  tradeName: z.string().trim().max(120, 'Trade Name is too long').nullable().optional(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (v) => v === '' || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(v),
      'GSTIN must be a valid 15-character uppercase code (e.g. 27AFXPT1740C1Z6)'
    )
    .nullable()
    .optional(),
  sellerState: z.string().trim().max(80).nullable().optional(),
  sellerStateCode: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[0-9]{2}$/.test(v), 'State code must be 2 digits (e.g. 27)')
    .nullable()
    .optional(),
  defaultHsnCode: z
    .string()
    .trim()
    .max(8, 'Default HSN must be 8 characters or fewer')
    .regex(/^[0-9A-Za-z]*$/, 'Default HSN must be alphanumeric')
    .nullable()
    .optional(),
  defaultGstRate: z
    .preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().finite().min(0, 'Default GST rate must be between 0 and 28').max(28, 'Default GST rate must be between 0 and 28').nullable()
    )
    .optional(),
});

export async function updateSiteSettings(formData: FormData) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const raw = {
    heroTitle: formData.get('heroTitle'),
    heroSubtitle: formData.get('heroSubtitle'),
    heroDescription: formData.get('heroDescription'),
    heroImageUrl: formData.get('heroImageUrl') || '',
    heroMobileImageUrl: formData.get('heroMobileImageUrl') || '',
    heroVideoUrl: formData.get('heroVideoUrl') || '',
    heroButtonText: formData.get('heroButtonText') || '',
    heroButtonLink: formData.get('heroButtonLink') || '',
    commonFaqs: formData.get('commonFaqs') || '',
    socialInstagram: optionalTrimmed(formData.get('socialInstagram')),
    socialFacebook: optionalTrimmed(formData.get('socialFacebook')),
    socialYoutube: optionalTrimmed(formData.get('socialYoutube')),
    businessAddress: optionalTrimmed(formData.get('businessAddress')),
    businessPhone: optionalTrimmed(formData.get('businessPhone')),
    tradeName: optionalTrimmed(formData.get('tradeName')),
    gstin: optionalTrimmed(formData.get('gstin')),
    sellerState: optionalTrimmed(formData.get('sellerState')),
    sellerStateCode: optionalTrimmed(formData.get('sellerStateCode')),
    defaultHsnCode: optionalTrimmed(formData.get('defaultHsnCode')),
    defaultGstRate: optionalTrimmed(formData.get('defaultGstRate')),
  };
  const parsed = siteSettingsSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const data = parsed.data;

  let commonFaqsParsed: Record<string, unknown>[] | undefined = undefined;
  if (data.commonFaqs) {
    try {
      commonFaqsParsed = JSON.parse(data.commonFaqs);
    } catch (e) {
      console.error('Invalid commonFaqs JSON');
    }
  }

  try {
    const updatePayload: Record<string, unknown> = {
      hero_title: data.heroTitle,
      hero_subtitle: data.heroSubtitle,
      hero_description: data.heroDescription,
      hero_image_url: data.heroImageUrl,
      hero_mobile_image_url: data.heroMobileImageUrl || null,
      hero_video_url: data.heroVideoUrl || null,
      hero_button_text: data.heroButtonText,
      hero_button_link: data.heroButtonLink,
      updated_at: new Date().toISOString(),
    };

    if (formData.has('socialInstagram')) updatePayload.social_instagram = data.socialInstagram ?? null;
    if (formData.has('socialFacebook')) updatePayload.social_facebook = data.socialFacebook ?? null;
    if (formData.has('socialYoutube')) updatePayload.social_youtube = data.socialYoutube ?? null;
    if (formData.has('businessAddress')) updatePayload.business_address = data.businessAddress ?? null;
    if (formData.has('businessPhone')) updatePayload.business_phone = data.businessPhone ?? null;
    if (formData.has('tradeName')) updatePayload.trade_name = data.tradeName || null;
    if (formData.has('gstin')) updatePayload.gstin = data.gstin ? data.gstin.toUpperCase() : null;
    if (formData.has('sellerState') && data.sellerState) updatePayload.seller_state = data.sellerState;
    if (formData.has('sellerStateCode') && data.sellerStateCode) updatePayload.seller_state_code = data.sellerStateCode;
    if (formData.has('defaultHsnCode') && data.defaultHsnCode) updatePayload.default_hsn_code = data.defaultHsnCode.toUpperCase();
    if (formData.has('defaultGstRate') && data.defaultGstRate !== null && data.defaultGstRate !== undefined) {
      updatePayload.default_gst_rate = data.defaultGstRate;
    }

    if (commonFaqsParsed !== undefined) {
      updatePayload.common_faqs = commonFaqsParsed;
    }

    const { error } = await supabase.from('site_settings').update(updatePayload).eq('id', 'default');

    if (error) {
      console.error('Update settings error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/');
    revalidatePath('/products');
    revalidatePath('/admin');
    revalidatePath('/admin/settings');
    revalidatePath('/admin/orders');
    revalidatePath('/admin/faqs');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Update settings exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

// ---------------------------------------------------------------------------
// ORDERS & OTHER ACTIONS
// ---------------------------------------------------------------------------

const statusSchema = z.enum(ORDER_STATUSES);

type ShippingMeta = {
  courierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
};

type UpdateOrderStatusResult =
  | {
      success: true;
      unchanged?: boolean;
      failedAt?: string | null;
      stockRestored?: boolean;
      warning?: string;
    }
  | {
      success: false;
      error: string;
    };

export async function updateOrderStatusAdmin(
  orderId: string,
  status: string,
  shippingMeta?: ShippingMeta
): Promise<UpdateOrderStatusResult> {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) {
    return { success: false, error: authCheck.error || 'You need admin access for this action.' };
  }

  const idParsed = uuidSchema.safeParse(orderId);
  const statusParsed = statusSchema.safeParse(status);

  if (!idParsed.success) return { success: false, error: 'Could not find that order.' };
  if (!statusParsed.success) return { success: false, error: 'Please choose a valid order status.' };

  try {
    const { data: order, error: fetchError } = await supabase
      .from('orders')
      .select('status')
      .eq('id', idParsed.data)
      .single();

    if (fetchError || !order) return { success: false, error: 'Order not found' };

    const currentStatus = order.status as OrderStatus;
    const nextStatus = statusParsed.data;

    if (currentStatus === nextStatus) {
      return { success: true, unchanged: true };
    }

    if (!canTransitionOrderStatus(currentStatus, nextStatus)) {
      return { success: false, error: `This order can't be moved from "${currentStatus.replace(/_/g, ' ')}" to "${nextStatus.replace(/_/g, ' ')}".` };
    }

    const nowIso = new Date().toISOString();
    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      updated_at: nowIso,
    };

    if (nextStatus === 'shipped') {
      updatePayload.shipped_at = nowIso;
      if (shippingMeta?.courierName !== undefined) {
        updatePayload.courier_name = shippingMeta.courierName?.trim() || null;
      }
      if (shippingMeta?.trackingNumber !== undefined) {
        updatePayload.tracking_number = shippingMeta.trackingNumber?.trim() || null;
      }
      if (shippingMeta?.trackingUrl !== undefined) {
        const cleanUrl = shippingMeta.trackingUrl?.trim() || null;
        if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
          return { success: false, error: 'Please enter a full tracking link starting with https://' };
        }
        updatePayload.tracking_url = cleanUrl;
      }
    } else if (nextStatus === 'delivered') {
      updatePayload.delivered_at = nowIso;
    } else if (nextStatus === 'failed') {
      updatePayload.failed_at = nowIso;
    }

    // Condition on previous status so concurrent requests cannot double-restore stock.
    // Use service-role client after verifyAdmin() so refresh_metrics_trigger can refresh
    // public.admin_daily_metrics without ownership/permission errors.
    const adminClient = createAdminClient();
    const { data: updatedOrder, error } = await adminClient
      .from('orders')
      .update(updatePayload)
      .eq('id', idParsed.data)
      .eq('status', currentStatus)
      .select('id, status, failed_at')
      .maybeSingle();

    if (error) {
      console.error('Update order status error:', error);
      return { success: false, error: 'An unexpected error occurred.' };
    }

    if (!updatedOrder) {
      return { success: false, error: 'Order status was already changed. Please refresh and try again.' };
    }

    let stockRestored = false;
    let warning: string | undefined;

    if (shouldRestoreStockOnTransition(currentStatus, nextStatus)) {
      const { data: orderItems, error: itemsError } = await adminClient
        .from('order_items')
        .select('product_id, quantity')
        .eq('order_id', idParsed.data);

      if (itemsError) {
        console.error('Fetch order items for stock restore error:', itemsError);
        warning = 'Order status updated, but failed to load items to restore stock.';
      } else if (orderItems && orderItems.length > 0) {
        const { error: restoreError } = await adminClient.rpc('atomic_restore_stock', {
          items: orderItems,
        });

        if (restoreError) {
          console.error('Restore stock error:', restoreError);
          warning = 'Order status updated, but automatic stock restoration failed. Please verify inventory.';
        } else {
          stockRestored = true;
        }
      }
    }

    if (
      nextStatus === 'shipped' ||
      nextStatus === 'delivered' ||
      nextStatus === 'cancelled' ||
      nextStatus === 'failed'
    ) {
      await sendOrderStatusEmail(idParsed.data, nextStatus, {
        courierName: shippingMeta?.courierName,
        trackingNumber: shippingMeta?.trackingNumber,
        trackingUrl: shippingMeta?.trackingUrl,
      }).catch((err) =>
        console.error('[EmailService] updateOrderStatusAdmin notification error:', err)
      );
      // WhatsApp automation temporarily disabled — re-enable later
      // await notifyOrderStatusChange(idParsed.data, nextStatus, {
      //   courierName: shippingMeta?.courierName,
      //   trackingNumber: shippingMeta?.trackingNumber,
      //   trackingUrl: shippingMeta?.trackingUrl,
      // }).catch((err) =>
      //   console.error('[WhatsApp] updateOrderStatusAdmin notification error:', err)
      // );
    }

    revalidatePath('/admin');
    revalidatePath('/admin/orders');
    revalidatePath('/account');
    revalidatePath('/account/orders');
    return {
      success: true,
      failedAt: updatedOrder.failed_at ?? null,
      stockRestored,
      ...(warning ? { warning } : {}),
    };
  } catch (error) {
    const err = error as Error;
    console.error('Update order status exception:', err);
    return { success: false, error: 'An unexpected error occurred.' };
  }
}



export async function syncMockData() {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  try {
    // Seed Categories
    const { count: catCount, error: catError } = await supabase.from('categories').select('*', { count: 'exact', head: true });
    if (catError) console.error(catError);
    if (catCount === 0) {
      await supabase.from('categories').insert([
        { name: 'Facial Kits', slug: 'facial-kits', description: 'Complete facial kits for salon-like results at home.', image_url: '/images/categories/facial-kits.png' },
        { name: 'Serums & Oils', slug: 'serums-oils', description: 'Potent serums and nourishing oils for targeted skincare treatments.', image_url: '/images/categories/serums.png' },
        { name: 'Cleansers', slug: 'cleansers', description: 'Gentle yet effective cleansers to purify and refresh your skin daily.', image_url: '/images/categories/cleansers.png' },
        { name: 'Face Masks', slug: 'face-masks', description: 'Luxurious face masks for deep cleansing, hydration, and radiant glow.', image_url: '/images/categories/masks.png' }
      ]);
    }

    // Seed Brands
    const { count: brandCount, error: brandError } = await supabase.from('brands').select('*', { count: 'exact', head: true });
    if (brandError) console.error(brandError);
    if (brandCount === 0) {
      await supabase.from('brands').insert([
        { name: 'O3+', slug: 'o3-plus', logo_url: '/images/brands/o3.png' },
        { name: 'VLCC', slug: 'vlcc', logo_url: '/images/brands/vlcc.png' },
        { name: 'Lotus Herbals', slug: 'lotus-herbals', logo_url: '/images/brands/lotus.png' },
        { name: 'Mamaearth', slug: 'mamaearth', logo_url: '/images/brands/mamaearth.png' },
        { name: 'Biotique', slug: 'biotique', logo_url: '/images/brands/biotique.png' },
        { name: 'Plum', slug: 'plum', logo_url: '/images/brands/plum.png' }
      ]);
    }

    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Seed exception:', err);
    return { error: 'Could not add starter data right now.' };
  }
}

// ---------------------------------------------------------------------------
// REVIEWS ACTIONS
// ---------------------------------------------------------------------------

export async function deleteReviewAdmin(reviewId: string) {
  const supabase = await createClient();
  const authCheck = await verifyAdmin(supabase);
  if (!authCheck.verified) return { error: authCheck.error };

  const idParsed = uuidSchema.safeParse(reviewId);
  if (!idParsed.success) return { error: 'Invalid review ID' };

  try {
    const { error } = await supabase.from('reviews').delete().eq('id', reviewId);
    if (error) {
      console.error('Delete review error:', error);
      return { error: 'An unexpected error occurred.' };
    }

    revalidatePath('/admin');
    revalidatePath('/products/[slug]', 'page');
    return { success: true };
  } catch (error) {
    const err = error as Error;
    console.error('Delete review exception:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

