'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Plus,
  Image as ImageIcon,
  Edit,
  Trash2,
  Loader2,
  Download,
  MoreHorizontal,
  Tag,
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

interface CategoriesTabProps {
  categories: CategoryItem[];
  deletingCategoryId: string | null;
  handleDeleteCategory: (id: string) => Promise<void>;
  handleCategorySubmit: (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ) => Promise<boolean>;
  loading: boolean;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'block text-xs font-medium text-[#1C1917] mb-1';

export default function CategoriesTab({
  categories,
  deletingCategoryId,
  handleDeleteCategory,
  handleCategorySubmit,
  loading,
}: CategoriesTabProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editItem, setEditItem] = useState<CategoryItem | null>(null);
  const [uploadedImg, setUploadedImg] = useState('');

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

  const requestDeleteCategory = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete category?',
      message: `Remove "${name}"? Products in this category will remain on your store without a category.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDeleteCategory(id);
        setIsModalLoading(false);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['ID', 'Name', 'Description', 'Image URL'];
    const rows = categories.map((c) => [c.id, c.name, c.description || '', c.image_url || '']);
    exportToCsv('beautylooks_categories', headers, rows);
  };

  const openAdd = () => {
    setEditItem(null);
    setUploadedImg('');
    setDrawerOpen(true);
  };

  const openEdit = (item: CategoryItem) => {
    setEditItem(item);
    setUploadedImg(item.image_url || '');
    setDrawerOpen(true);
  };

  const isEdit = Boolean(editItem);
  const formId = 'admin-category-form';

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
        title="Categories"
        description="Organize your products into easy-to-browse groups."
        actions={
          <>
            <ActionMenu
              ariaLabel="Category options"
              trigger={<MoreHorizontal size={17} />}
              buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
              items={[
                {
                  label: `Export CSV (${categories.length})`,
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
              Add category
            </button>
          </>
        }
      />

      {categories.length === 0 ? (
        <AdminCard>
          <AdminEmptyState
            icon={<Tag size={20} />}
            title="No categories yet"
            description="Create groups like Facial Kits, Serums, or Cleansers."
          />
        </AdminCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((c) => (
            <AdminCard key={c.id} className="overflow-hidden flex flex-col justify-between">
              <div className="h-36 bg-[#F5F3EF] relative flex items-center justify-center">
                {c.image_url ? (
                  <Image src={c.image_url} alt={c.name} fill sizes="360px" className="object-cover" />
                ) : (
                  <ImageIcon size={22} className="text-[#9C948A]" />
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-base text-[#1C1917]">{c.name}</h3>
                  <p className="text-xs text-[#68625B] line-clamp-2 mt-1 leading-relaxed">
                    {c.description || 'No description added yet.'}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-[#E8E2DA]">
                  <span className="text-xs text-[#68625B] truncate">/categories/{c.slug}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="p-1.5 border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] cursor-pointer"
                      aria-label={`Edit ${c.name}`}
                    >
                      <Edit size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteCategory(c.id, c.name)}
                      disabled={deletingCategoryId === c.id}
                      className="p-1.5 border border-[#E8E2DA] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-[#68625B] rounded-lg cursor-pointer disabled:opacity-50"
                      aria-label={`Delete ${c.name}`}
                    >
                      {deletingCategoryId === c.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </AdminCard>
          ))}
        </div>
      )}

      <SlideOverDrawer
        isOpen={drawerOpen}
        onClose={() => !loading && setDrawerOpen(false)}
        title={isEdit ? 'Edit category' : 'Add category'}
        subtitle={isEdit ? editItem?.name : 'Create a new product category.'}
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
              {isEdit ? 'Save changes' : 'Save category'}
            </button>
          </>
        }
      >
        <form
          id={formId}
          key={editItem?.id || 'new-category'}
          onSubmit={async (e) => {
            const ok = await handleCategorySubmit(e, isEdit);
            if (ok) setDrawerOpen(false);
          }}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={editItem!.id} />}

          <AdminCard padding="md" className="space-y-4">
            <div>
              <label className={LABEL_CLASS}>Category name *</label>
              <input
                type="text"
                name="name"
                required
                defaultValue={editItem?.name || ''}
                placeholder="e.g., Facial Kits"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Short description</label>
              <textarea
                name="description"
                rows={3}
                defaultValue={editItem?.description || ''}
                placeholder="Brief summary of products in this group"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <ImageUploader
                label="Cover image"
                folder="categories"
                currentValue={uploadedImg}
                onChange={setUploadedImg}
              />
              <input type="hidden" name="imageUrl" value={uploadedImg} />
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
              fallbackTitle={editItem ? `Buy ${editItem.name} Online in India` : 'Shop Category'}
              fallbackDescription={
                editItem?.seo_intro ||
                editItem?.description ||
                'Shop genuine beauty products delivered across Mumbai and India.'
              }
              urlPath={editItem ? `/categories/${editItem.slug}` : '/categories/new-category'}
            >
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Intro paragraph on category page (optional)</label>
                <textarea
                  name="seoIntro"
                  rows={2}
                  defaultValue={editItem?.seo_intro || ''}
                  placeholder="Short intro shown at the top of the category page"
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
