'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import CategoriesTab from '../tabs/CategoriesTab';
import { deleteCategory, createCategory, updateCategory } from '@/app/actions/adminActions';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  seo_intro?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

export default function CategoriesClient({ initialCategories }: { initialCategories: CategoryItem[] }) {
  const router = useRouter();
  const [categories, setCategories] = useState<CategoryItem[]>(initialCategories);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const handleDeleteCategory = async (id: string) => {
    setDeletingCategoryId(id);
    try {
      const res = await deleteCategory(id);
      if (res && res.error) {
        toast.error(res.error);
      } else {
        setCategories((prev) => prev.filter((c) => c.id !== id));
        toast.success('Category deleted.');
        router.refresh();
      }
    } catch {
      toast.error('Could not delete this category. Please try again.');
    } finally {
      setDeletingCategoryId(null);
    }
  };

  const handleCategorySubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ): Promise<boolean> => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const res = isEdit ? await updateCategory(formData) : await createCategory(formData);
      if (res && res.error) {
        toast.error(res.error);
        return false;
      }
      toast.success(isEdit ? 'Category updated.' : 'Category added.');
      router.refresh();
      return true;
    } catch {
      toast.error('Could not save this category. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  return (
    <CategoriesTab
      categories={categories}
      deletingCategoryId={deletingCategoryId}
      handleDeleteCategory={handleDeleteCategory}
      handleCategorySubmit={handleCategorySubmit}
      loading={loading}
    />
  );
}
