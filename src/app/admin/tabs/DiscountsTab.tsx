'use client';

import React, { useState } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Loader2,
  Percent,
  AlertCircle,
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
  AdminStatusBadge,
  SlideOverDrawer,
} from '@/components/admin/ui';

export interface DiscountCode {
  id: string;
  code: string;
  discount_percent: number;
  valid_until: string | null;
  usage_limit: number | null;
  usage_count: number;
  is_active: boolean;
  created_at: string;
}

interface DiscountsTabProps {
  discountCodes: DiscountCode[];
  deletingId?: string | null;
  handleDelete?: (id: string) => Promise<void>;
  handleSubmit?: (
    e: React.FormEvent<HTMLFormElement>,
    editItem: DiscountCode | null
  ) => Promise<boolean>;
  loading?: boolean;
  errorMsg?: string;
  setErrorMsg?: (msg: string) => void;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'block text-xs font-medium text-[#1C1917] mb-1';

function getCouponState(c: DiscountCode): { label: string; tone: 'success' | 'neutral' | 'warning' | 'danger' } {
  if (!c.is_active) return { label: 'Paused', tone: 'neutral' };
  if (c.valid_until && new Date(c.valid_until) < new Date()) return { label: 'Expired', tone: 'danger' };
  if (c.usage_limit && c.usage_count >= c.usage_limit) return { label: 'Limit reached', tone: 'warning' };
  return { label: 'Live', tone: 'success' };
}

export default function DiscountsTab({
  discountCodes,
  deletingId = null,
  handleDelete,
  handleSubmit,
  loading = false,
  errorMsg = '',
  setErrorMsg = () => {},
}: DiscountsTabProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editItem, setEditItem] = useState<DiscountCode | null>(null);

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

  const requestDelete = (id: string, code: string) => {
    if (!handleDelete) return;
    setConfirmModal({
      isOpen: true,
      title: 'Delete coupon code?',
      message: `Remove "${code}"? Customers will no longer be able to use it at checkout.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDelete(id);
        setIsModalLoading(false);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['Code', 'Discount (%)', 'Used', 'Limit', 'Expires', 'Status'];
    const rows = discountCodes.map((c) => [
      c.code,
      `${c.discount_percent}%`,
      c.usage_count,
      c.usage_limit || 'Unlimited',
      c.valid_until || 'No expiry',
      getCouponState(c).label,
    ]);
    exportToCsv('beautylooks_discounts', headers, rows);
  };

  const openAdd = () => {
    setEditItem(null);
    setErrorMsg('');
    setDrawerOpen(true);
  };

  const openEdit = (item: DiscountCode) => {
    setEditItem(item);
    setErrorMsg('');
    setDrawerOpen(true);
  };

  const formId = 'admin-discount-form';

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
        title="Discounts"
        description="Create coupon codes shoppers can apply at checkout."
        actions={
          <>
            <ActionMenu
              ariaLabel="Discount options"
              trigger={<MoreHorizontal size={17} />}
              buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
              items={[
                {
                  label: `Export CSV (${discountCodes.length})`,
                  icon: <Download size={15} />,
                  onClick: handleExportCsv,
                },
              ]}
            />
            <button
              type="button"
              onClick={openAdd}
              className="px-4 py-2 bg-[#8F6E47] hover:bg-[#785B38] text-white rounded-lg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus size={16} />
              Add coupon
            </button>
          </>
        }
      />

      <AdminCard>
        {discountCodes.length === 0 ? (
          <AdminEmptyState
            icon={<Percent size={20} />}
            title="No coupon codes yet"
            description="Create a code like WELCOME10 to offer a percentage discount."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[640px]">
              <thead>
                <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B]">
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E2DA]">
                {discountCodes.map((c) => {
                  const state = getCouponState(c);
                  const percentUsed =
                    c.usage_limit && c.usage_limit > 0
                      ? Math.min(100, Math.round((c.usage_count / c.usage_limit) * 100))
                      : null;
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF9F7] transition-colors">
                      <td className="px-5 py-3.5 font-mono font-semibold text-[#1C1917] uppercase">
                        {c.code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#1C1917]">
                        {c.discount_percent}% off
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs text-[#1C1917]">
                          {c.usage_count}
                          {c.usage_limit ? ` / ${c.usage_limit}` : ' used'}
                        </div>
                        {percentUsed !== null && (
                          <div className="w-24 h-1.5 bg-[#F5F3EF] rounded-full overflow-hidden mt-1">
                            <div
                              className="h-full bg-[#8F6E47] rounded-full"
                              style={{ width: `${percentUsed}%` }}
                            />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#68625B] whitespace-nowrap">
                        {c.valid_until
                          ? new Date(c.valid_until).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Never'}
                      </td>
                      <td className="px-4 py-3.5">
                        <AdminStatusBadge label={state.label} tone={state.tone} />
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-2 border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors inline-flex cursor-pointer"
                          aria-label={`Edit ${c.code}`}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(c.id, c.code)}
                          disabled={deletingId === c.id}
                          className="p-2 border border-[#E8E2DA] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-[#68625B] rounded-lg transition-colors inline-flex cursor-pointer disabled:opacity-50"
                          aria-label={`Delete ${c.code}`}
                        >
                          {deletingId === c.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <SlideOverDrawer
        isOpen={drawerOpen}
        onClose={() => {
          if (loading) return;
          setDrawerOpen(false);
          setErrorMsg('');
        }}
        title={editItem ? 'Edit coupon code' : 'Add coupon code'}
        subtitle={editItem ? editItem.code : 'Customers can enter this code at checkout.'}
        size="md"
        footer={
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setDrawerOpen(false);
                setErrorMsg('');
              }}
              className="px-4 py-2 border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] rounded-lg text-sm font-medium text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={loading}
              className="px-5 py-2 bg-[#8F6E47] hover:bg-[#785B38] text-white rounded-lg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              {editItem ? 'Save changes' : 'Create coupon'}
            </button>
          </>
        }
      >
        <AdminCard padding="md">
          <form
            id={formId}
            key={editItem?.id || 'new-discount'}
            onSubmit={async (e) => {
              if (!handleSubmit) return;
              const ok = await handleSubmit(e, editItem);
              if (ok) {
                setDrawerOpen(false);
                setEditItem(null);
              }
            }}
            className="space-y-4"
          >
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle size={14} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className={LABEL_CLASS}>Coupon code *</label>
              <input
                type="text"
                name="code"
                required
                defaultValue={editItem?.code || ''}
                placeholder="e.g., WELCOME10"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Discount percentage *</label>
              <div className="relative">
                <input
                  type="number"
                  name="discount_percent"
                  required
                  min="1"
                  max="100"
                  defaultValue={editItem?.discount_percent || ''}
                  placeholder="10"
                  className={`${INPUT_CLASS} pr-8`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#68625B]">
                  %
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Usage limit (optional)</label>
                <input
                  type="number"
                  name="usage_limit"
                  min="1"
                  defaultValue={editItem?.usage_limit || ''}
                  placeholder="Unlimited"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Expiry date (optional)</label>
                <input
                  type="date"
                  name="valid_until"
                  defaultValue={editItem?.valid_until ? editItem.valid_until.split('T')[0] : ''}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] cursor-pointer pt-1">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked={editItem ? editItem.is_active : true}
                className="rounded border-[#E8E2DA] accent-[#8F6E47]"
              />
              Live (customers can use this code)
            </label>
          </form>
        </AdminCard>
      </SlideOverDrawer>
    </div>
  );
}
