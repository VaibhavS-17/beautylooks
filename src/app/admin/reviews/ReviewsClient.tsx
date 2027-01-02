'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import ReviewsTab, { AdminReview } from '../tabs/ReviewsTab';
import { deleteReviewAdmin } from '@/app/actions/adminActions';

export default function ReviewsClient({ initialReviews }: { initialReviews: AdminReview[] }) {
  const router = useRouter();
  const [reviews, setReviews] = useState<AdminReview[]>(initialReviews);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  React.useEffect(() => {
    setReviews(initialReviews);
  }, [initialReviews]);

  const handleDeleteReview = async (reviewId: string) => {
    setDeletingReviewId(reviewId);
    try {
      const res = await deleteReviewAdmin(reviewId);
      if (res.error) {
        toast.error(res.error);
      } else {
        setReviews((prev) => prev.filter((r) => r.id !== reviewId));
        toast.success('Review deleted.');
        router.refresh();
      }
    } catch {
      toast.error('Could not delete this review. Please try again.');
    } finally {
      setDeletingReviewId(null);
    }
  };

  return (
    <ReviewsTab
      reviews={reviews}
      deletingReviewId={deletingReviewId}
      handleDeleteReview={handleDeleteReview}
    />
  );
}
