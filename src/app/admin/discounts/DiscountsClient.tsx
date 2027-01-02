'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import DiscountsTab, { DiscountCode } from '../tabs/DiscountsTab';
import {
  createDiscountCode,
  updateDiscountCode,
  deleteDiscountCode,
} from '@/app/actions/adminDiscountActions';

export default function DiscountsClient({
  initialDiscountCodes,
}: {
  initialDiscountCodes: DiscountCode[];
}) {
  const router = useRouter();
  const [discountCodes, setDiscountCodes] = useState<DiscountCode[]>(initialDiscountCodes);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  React.useEffect(() => {
    setDiscountCodes(initialDiscountCodes);
  }, [initialDiscountCodes]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await deleteDiscountCode(id);
      if (res && res.error) {
        toast.error(res.error);
      } else {
        setDiscountCodes((prev) => prev.filter((d) => d.id !== id));
        toast.success('Coupon deleted.');
        router.refresh();
      }
    } catch {
      toast.error('Could not delete this coupon. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    editItem: DiscountCode | null
  ): Promise<boolean> => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const formData = new FormData(e.currentTarget);
      const data = {
        code: formData.get('code') as string,
        discount_percent: Number(formData.get('discount_percent')),
        valid_until: formData.get('valid_until') ? (formData.get('valid_until') as string) : null,
        usage_limit: formData.get('usage_limit') ? Number(formData.get('usage_limit')) : null,
        is_active: formData.get('is_active') === 'on',
      };

      const res = editItem
        ? await updateDiscountCode(editItem.id, data)
        : await createDiscountCode(data);

      if (res && res.error) {
        setErrorMsg(res.error);
        toast.error(res.error);
        return false;
      }
      toast.success(editItem ? 'Coupon updated.' : 'Coupon created.');
      router.refresh();
      return true;
    } catch {
      const msg = 'Could not save this coupon. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
      return false;
    } finally {
      setLoading(false);
    }
  };

  return (
    <DiscountsTab
      discountCodes={discountCodes}
      deletingId={deletingId}
      handleDelete={handleDelete}
      handleSubmit={handleSubmit}
      loading={loading}
      errorMsg={errorMsg}
      setErrorMsg={setErrorMsg}
    />
  );
}
