'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import ProductsTab from '../tabs/ProductsTab';
import { deleteProductAdmin, createProduct, updateProduct } from '@/app/actions/adminActions';

interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription: string | null;
  price: number;
  salePrice: number | null;
  stockQuantity: number;
  isActive: boolean;
  isFeatured: boolean;
  skinType: 'all' | 'oily' | 'dry' | 'combination' | 'sensitive';
  images: string[];
  brandId: string | null;
  categoryId: string | null;
  brand: string;
  category: string;
  faqs: Array<{ question: string; answer: string }>;
  metaTitle?: string | null;
  metaDescription?: string | null;
  sku?: string | null;
  gtin?: string | null;
  hsnCode?: string | null;
  gstRate?: number | null;
  imageAlts?: string[];
  ingredients?: string | null;
  howToUse?: string | null;
  benefits?: string | null;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface BrandItem {
  id: string;
  name: string;
}

export default function ProductsClient({
  initialProducts,
  initialCategories,
  initialBrands,
}: {
  initialProducts: AdminProduct[];
  initialCategories: CategoryItem[];
  initialBrands: BrandItem[];
}) {
  const router = useRouter();
  const [products, setProducts] = useState<AdminProduct[]>(initialProducts);
  const [categories] = useState<CategoryItem[]>(initialCategories);
  const [brands] = useState<BrandItem[]>(initialBrands);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  const handleDeleteProduct = async (id: string) => {
    setDeletingProductId(id);
    try {
      const res = await deleteProductAdmin(id);
      if (res.error) {
        toast.error(res.error);
      } else {
        setProducts((prev) => prev.filter((p) => p.id !== id));
        toast.success('Product deleted.');
        router.refresh();
      }
    } catch {
      toast.error('Could not delete this product. Please try again.');
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleProductSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ): Promise<boolean> => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const res = isEdit ? await updateProduct(formData) : await createProduct(formData);
      if (res.error) {
        toast.error(res.error);
        return false;
      }
      toast.success(isEdit ? 'Product updated.' : 'Product added.');
      router.refresh();
      return true;
    } catch {
      toast.error('Could not save this product. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProductsTab
      products={products}
      categories={categories}
      brands={brands}
      deletingProductId={deletingProductId}
      handleDeleteProduct={handleDeleteProduct}
      handleProductSubmit={handleProductSubmit}
      loading={loading}
    />
  );
}
