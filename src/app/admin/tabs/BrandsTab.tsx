'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Plus,
  Award,
  Edit,
  Trash2,
  Loader2,
  Download,
  MoreHorizontal,
} from 'lucide-react';
import ImageUploader from '@/components/admin/ImageUploader';
import SeoEditorCard from '@/components/admin/SeoEditorCard';
import AdminConfirmationModal from '../components/AdminConfirmationModal';
import { exportToCsv } from '../utils/exportToCsv';
import {
  ActionMenu,
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
  CollapsibleSection,
  SlideOverDrawer,
} from '@/components/admin/ui';

interface BrandItem {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

interface BrandsTabProps {
  brands: BrandItem[];
  deletingBrandId: string | null;
  handleDeleteBrand: (id: string) => Promise<void>;
  handleBrandSubmit: (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ) => Promise<boolean>;
  loading: boolean;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'block text-xs font-medium text-[#1C1917] mb-1';

export default function BrandsTab({
  brands,
  deletingBrandId,
  handleDeleteBrand,
  handleBrandSubmit,
  loading,
}: BrandsTabProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editItem, setEditItem] = useState<BrandItem | null>(null);
  const [uploadedLogo, setUploadedLogo] = useState('');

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

  const requestDeleteBrand = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete brand?',
      message: `Remove "${name}"? Products linked to this brand will remain on your store without a brand.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDeleteBrand(id);
        setIsModalLoading(false);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['ID', 'Name', 'Logo URL'];
    const rows = brands.map((b) => [b.id, b.name, b.logo_url || '']);
    exportToCsv('beautylooks_brands', headers, rows);
  };

  const openAdd = () => {
    setEditItem(null);
    setUploadedLogo('');
    setDrawerOpen(true);
  };

  const openEdit = (item: BrandItem) => {
    setEditItem(item);
    setUploadedLogo(item.logo_url || '');
    setDrawerOpen(true);
  };

  const isEdit = Boolean(editItem);
  const formId = 'admin-brand-form';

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
        title="Brands"
        description="Manage the brands and logos featured in your store."
        actions={
          <>
            <ActionMenu
              ariaLabel="Brand options"
              trigger={<MoreHorizontal size={17} />}
              buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
              items={[
                {
                  label: `Export CSV (${brands.length})`,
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
              Add brand
            </button>
          </>
        }
      />

      {brands.length === 0 ? (
        <AdminCard>
          <AdminEmptyState
            icon={<Award size={20} />}
            title="No brands yet"
            description="Add the brands you carry so shoppers can browse by brand."
          />
        </AdminCard>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {brands.map((b) => (
            <AdminCard
              key={b.id}
              padding="md"
              className="flex flex-col items-center text-center justify-between gap-3"
            >
              <div className="w-full h-20 bg-white rounded-lg border border-[#E8E2DA] overflow-hidden flex items-center justify-center relative shrink-0 p-2">
                {b.logo_url ? (
                  <Image src={b.logo_url} alt={b.name} fill sizes="160px" className="object-contain p-2" />
                ) : (
                  <Award size={22} className="text-[#9C948A]" />
                )}
              </div>
              <div className="min-w-0 w-full">
                <h3 className="font-semibold text-sm text-[#1C1917] truncate">{b.name}</h3>
                <p className="text-xs text-[#68625B] truncate mt-0.5" title={`/brands/${b.slug}`}>
                  /brands/{b.slug}
                </p>
              </div>
              <div className="flex items-center gap-1.5 pt-2.5 border-t border-[#E8E2DA] w-full justify-center">
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="p-1.5 border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] cursor-pointer"
                  aria-label={`Edit ${b.name}`}
                >
                  <Edit size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => requestDeleteBrand(b.id, b.name)}
                  disabled={deletingBrandId === b.id}
                  className="p-1.5 border border-[#E8E2DA] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-[#68625B] rounded-lg cursor-pointer disabled:opacity-50"
                  aria-label={`Delete ${b.name}`}
                >
                  {deletingBrandId === b.id ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                </button>
              </div>
            </AdminCard>
          ))}
        </div>
      )}

      <SlideOverDrawer
        isOpen={drawerOpen}
        onClose={() => !loading && setDrawerOpen(false)}
        title={isEdit ? 'Edit brand' : 'Add brand'}
        subtitle={isEdit ? editItem?.name : 'Add a brand name and logo.'}
        size="md"
        footer={
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => setDrawerOpen(false)}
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
              {isEdit ? 'Save changes' : 'Save brand'}
            </button>
          </>
        }
      >
        <form
          id={formId}
          key={editItem?.id || 'new-brand'}
          onSubmit={async (e) => {
            const ok = await handleBrandSubmit(e, isEdit);
            if (ok) setDrawerOpen(false);
          }}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={editItem!.id} />}

          <AdminCard padding="md" className="space-y-4">
            <div>
              <label className={LABEL_CLASS}>Brand name *</label>
              <input
                type="text"
                name="name"
                required
                defaultValue={editItem?.name || ''}
                placeholder="e.g., Floractive"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <ImageUploader
                label="Brand logo"
                folder="brands"
                currentValue={uploadedLogo}
                onChange={setUploadedLogo}
              />
              <input type="hidden" name="logoUrl" value={uploadedLogo} />
            </div>
          </AdminCard>

          <CollapsibleSection
            keepMounted
            title="Google search preview"
            description="Optional — leave blank to use automatic text"
          >
            <SeoEditorCard
              embedded
              initialMetaTitle={editItem?.meta_title}
              initialMetaDescription={editItem?.meta_description}
              fallbackTitle={editItem ? `Buy ${editItem.name} Products Online in India` : 'Shop Brand'}
              fallbackDescription={
                editItem?.description ||
                'Shop genuine skincare and cosmetics delivered across Mumbai and India.'
              }
              urlPath={editItem ? `/brands/${editItem.slug}` : '/brands/new-brand'}
            >
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Brand description (optional)</label>
                <textarea
                  name="description"
                  rows={2}
                  defaultValue={editItem?.description || ''}
                  placeholder="Short overview shown on the brand page"
                  className={INPUT_CLASS}
                />
              </div>
            </SeoEditorCard>
          </CollapsibleSection>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
