'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Search,
  Star,
  Trash2,
  ExternalLink,
  MessageSquare,
  Loader2,
  Download,
  MoreHorizontal,
} from 'lucide-react';
import AdminConfirmationModal from '../components/AdminConfirmationModal';
import { exportToCsv } from '../utils/exportToCsv';
import {
  ActionMenu,
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
} from '@/components/admin/ui';

export interface AdminReview {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  customerName: string;
  customerPhone: string | null;
  productId: string | null;
  productName: string;
  productSlug: string | null;
  productImage: string | null;
}

interface ReviewsTabProps {
  reviews: AdminReview[];
  deletingReviewId: string | null;
  handleDeleteReview: (reviewId: string) => Promise<void> | void;
}

export default function ReviewsTab({
  reviews,
  deletingReviewId,
  handleDeleteReview,
}: ReviewsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    action: async () => {},
  });
  const [isModalLoading, setIsModalLoading] = useState(false);

  const stats = useMemo(() => {
    const total = reviews.length;
    if (total === 0) {
      return { total: 0, average: 0, breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
    }
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      breakdown[r.rating] = (breakdown[r.rating] || 0) + 1;
    });
    return { total, average: sum / total, breakdown };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    let result = [...reviews];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (r) =>
          r.productName.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.comment.toLowerCase().includes(q)
      );
    }
    if (ratingFilter !== 'all') {
      const target = parseInt(ratingFilter, 10);
      result = result.filter((r) => r.rating === target);
    }
    return result;
  }, [reviews, searchQuery, ratingFilter]);

  const totalPages = Math.ceil(filteredReviews.length / pageSize) || 1;
  const paginatedReviews = filteredReviews.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const requestDeleteReview = (reviewId: string, customerName: string, productName: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete review?',
      message: `Remove ${customerName}'s review for "${productName}"? This cannot be undone.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDeleteReview(reviewId);
        setIsModalLoading(false);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['Review ID', 'Product Name', 'Customer Name', 'Rating', 'Comment', 'Date'];
    const rows = filteredReviews.map((r) => [
      r.id,
      r.productName,
      r.customerName,
      r.rating,
      r.comment,
      r.createdAt,
    ]);
    exportToCsv('beautylooks_reviews', headers, rows);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Delete"
        isDanger
        isLoading={isModalLoading}
        onConfirm={confirmModal.action}
        onClose={() => !isModalLoading && setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />

      <AdminPageHeader
        title="Reviews"
        description={
          stats.total > 0
            ? `${stats.average.toFixed(1)} average rating across ${stats.total} customer ${stats.total === 1 ? 'review' : 'reviews'}.`
            : 'Read and manage ratings left by customers.'
        }
        actions={
          <ActionMenu
            ariaLabel="Review options"
            trigger={<MoreHorizontal size={17} />}
            buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
            items={[
              {
                label: `Export CSV (${filteredReviews.length})`,
                icon: <Download size={15} />,
                onClick: handleExportCsv,
              },
            ]}
          />
        }
      />

      {/* Rating Filter Summary */}
      {stats.total > 0 && (
        <div className="grid grid-cols-5 gap-2 sm:gap-3">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = stats.breakdown[stars] || 0;
            const percentage = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
            const active = ratingFilter === stars.toString();
            return (
              <button
                key={stars}
                type="button"
                onClick={() => {
                  setRatingFilter(active ? 'all' : stars.toString());
                  setCurrentPage(1);
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F5EFE6] border-[#8F6E47]'
                    : 'bg-white border-[#E8E2DA] hover:border-[#D6CFC2]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium text-[#1C1917]">
                  <span className="inline-flex items-center gap-1">
                    {stars}
                    <Star size={11} className="text-[#8F6E47] fill-[#8F6E47]" />
                  </span>
                  <span className="text-[#68625B] tabular-nums">{count}</span>
                </div>
                <div className="w-full bg-[#F5F3EF] h-1.5 rounded-full overflow-hidden mt-2">
                  <div
                    className="bg-[#8F6E47] h-full rounded-full"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9C948A]" />
          <input
            type="text"
            placeholder="Search by product, customer, or comment…"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 bg-white border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] placeholder:text-[#9C948A] focus:outline-none focus:border-[#8F6E47]"
          />
        </div>
        {(searchQuery || ratingFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setRatingFilter('all');
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm font-medium text-[#785B38] hover:underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      {/* Reviews Grid */}
      {paginatedReviews.length === 0 ? (
        <AdminCard>
          <AdminEmptyState
            icon={<MessageSquare size={20} />}
            title="No reviews found"
            description={
              reviews.length === 0
                ? 'Customer reviews will show up here once buyers rate their orders.'
                : 'Try clearing your search or star filter.'
            }
          />
        </AdminCard>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedReviews.map((review) => (
              <AdminCard key={review.id} padding="md" className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#F5EFE6] text-[#785B38] flex items-center justify-center shrink-0 font-semibold text-xs">
                        {review.customerName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-[#1C1917] truncate">
                          {review.customerName}
                        </p>
                        <p className="text-xs text-[#68625B]">{review.createdAt}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {[...Array(5)].map((_, idx) => (
                        <Star
                          key={idx}
                          size={13}
                          className={
                            idx < review.rating
                              ? 'text-[#8F6E47] fill-[#8F6E47]'
                              : 'text-[#E8E2DA]'
                          }
                        />
                      ))}
                    </div>
                  </div>

                  {review.productName && (
                    <div className="flex items-center justify-between gap-2 bg-[#FAF9F7] px-3 py-2 rounded-lg border border-[#E8E2DA]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {review.productImage && (
                          <div className="relative w-8 h-8 rounded-md overflow-hidden bg-white shrink-0 border border-[#E8E2DA]">
                            <Image src={review.productImage} alt={review.productName} fill sizes="32px" className="object-cover" />
                          </div>
                        )}
                        <span className="text-xs font-medium text-[#1C1917] truncate">
                          {review.productName}
                        </span>
                      </div>
                      {review.productSlug && (
                        <Link
                          href={`/products/${review.productSlug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#68625B] hover:text-[#1C1917] p-1 shrink-0"
                          title="Open product page"
                        >
                          <ExternalLink size={14} />
                        </Link>
                      )}
                    </div>
                  )}

                  <p className="text-sm text-[#1C1917] leading-relaxed">
                    {review.comment ? `“${review.comment}”` : 'No written comment.'}
                  </p>
                </div>

                <div className="flex justify-end pt-3 border-t border-[#E8E2DA]">
                  <button
                    type="button"
                    onClick={() => requestDeleteReview(review.id, review.customerName, review.productName)}
                    disabled={deletingReviewId === review.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {deletingReviewId === review.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Trash2 size={13} />
                    )}
                    {deletingReviewId === review.id ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              </AdminCard>
            ))}
          </div>

          {filteredReviews.length > pageSize && (
            <div className="flex items-center justify-between text-xs text-[#68625B] pt-1">
              <span>
                Showing {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, filteredReviews.length)} of {filteredReviews.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-[#1C1917] font-medium hover:bg-[#F5F3EF] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="font-medium text-[#1C1917]">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                  className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-[#1C1917] font-medium hover:bg-[#F5F3EF] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
