'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import BrandsTab from '../tabs/BrandsTab';
import { deleteBrand, createBrand, updateBrand } from '@/app/actions/adminActions';

interface BrandItem {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

export default function BrandsClient({ initialBrands }: { initialBrands: BrandItem[] }) {
  const router = useRouter();
  const [brands, setBrands] = useState<BrandItem[]>(initialBrands);
  const [deletingBrandId, setDeletingBrandId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setBrands(initialBrands);
  }, [initialBrands]);

  const handleDeleteBrand = async (id: string) => {
    setDeletingBrandId(id);
    try {
      const res = await deleteBrand(id);
      if (res && res.error) {
        toast.error(res.error);
      } else {
        setBrands((prev) => prev.filter((b) => b.id !== id));
        toast.success('Brand deleted.');
        router.refresh();
      }
    } catch {
      toast.error('Could not delete this brand. Please try again.');
    } finally {
      setDeletingBrandId(null);
    }
  };

  const handleBrandSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ): Promise<boolean> => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const res = isEdit ? await updateBrand(formData) : await createBrand(formData);
      if (res && res.error) {
        toast.error(res.error);
        return false;
      }
      toast.success(isEdit ? 'Brand updated.' : 'Brand added.');
      router.refresh();
      return true;
    } catch {
      toast.error('Could not save this brand. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  return (
    <BrandsTab
      brands={brands}
      deletingBrandId={deletingBrandId}
      handleDeleteBrand={handleDeleteBrand}
      handleBrandSubmit={handleBrandSubmit}
      loading={loading}
    />
  );
}
