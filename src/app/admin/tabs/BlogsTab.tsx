'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Search,
  Plus,
  Image as ImageIcon,
  Edit,
  Trash2,
  Loader2,
  Download,
  MoreHorizontal,
  FileText,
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
  AdminStatusBadge,
  CollapsibleSection,
  SlideOverDrawer,
} from '@/components/admin/ui';

interface BlogItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image: string | null;
  is_published: boolean;
  published_at: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  primary_keyword?: string | null;
  related_category_slug?: string | null;
}

interface BlogsTabProps {
  blogPosts: BlogItem[];
  deletingBlogId: string | null;
  handleDeleteBlog: (id: string) => Promise<void>;
  handleBlogSubmit: (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ) => Promise<boolean>;
  loading: boolean;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'block text-xs font-medium text-[#1C1917] mb-1';

export default function BlogsTab({
  blogPosts,
  deletingBlogId,
  handleDeleteBlog,
  handleBlogSubmit,
  loading,
}: BlogsTabProps) {
  const [blogSearch, setBlogSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editItem, setEditItem] = useState<BlogItem | null>(null);
  const [uploadedCover, setUploadedCover] = useState('');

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

  const requestDeleteBlog = (id: string, title: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete post?',
      message: `Remove "${title}" from your Journal? This cannot be undone.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDeleteBlog(id);
        setIsModalLoading(false);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['Title', 'Summary', 'Status', 'Published Date'];
    const rows = blogPosts.map((b) => [
      b.title,
      b.excerpt || '',
      b.is_published ? 'Published' : 'Draft',
      b.published_at || '',
    ]);
    exportToCsv('beautylooks_journal', headers, rows);
  };

  const filteredBlogs = blogPosts.filter((b) =>
    b.title.toLowerCase().includes(blogSearch.trim().toLowerCase())
  );

  const openAdd = () => {
    setEditItem(null);
    setUploadedCover('');
    setDrawerOpen(true);
  };

  const openEdit = (item: BlogItem) => {
    setEditItem(item);
    setUploadedCover(item.cover_image || '');
    setDrawerOpen(true);
  };

  const isEdit = Boolean(editItem);
  const formId = 'admin-blog-form';

  return (
    <div className="space-y-5 animate-fade-in" suppressHydrationWarning>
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
        title="Journal"
        description="Write skincare guides and beauty tips for your shoppers."
        actions={
          <>
            <ActionMenu
              ariaLabel="Journal options"
              trigger={<MoreHorizontal size={17} />}
              buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
              items={[
                {
                  label: `Export CSV (${blogPosts.length})`,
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
              New post
            </button>
          </>
        }
      />

      <div className="relative max-w-md">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9C948A]" />
        <input
          type="text"
          placeholder="Search posts…"
          value={blogSearch}
          onChange={(e) => setBlogSearch(e.target.value)}
          className="pl-9 pr-4 py-2 border border-[#E8E2DA] rounded-lg text-sm focus:outline-none focus:border-[#8F6E47] bg-white w-full text-[#1C1917] placeholder:text-[#9C948A]"
        />
      </div>

      <AdminCard>
        {filteredBlogs.length === 0 ? (
          <AdminEmptyState
            icon={<FileText size={20} />}
            title="No posts yet"
            description="Share skincare tips and product guides to help shoppers choose."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[640px]">
              <thead>
                <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B]">
                  <th className="px-5 py-3">Post</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Published</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E2DA]">
                {filteredBlogs.map((blog) => (
                  <tr key={blog.id} className="hover:bg-[#FAF9F7] transition-colors">
                    <td className="px-5 py-3.5 max-w-md">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 bg-[#F5F3EF] border border-[#E8E2DA] rounded-lg overflow-hidden relative shrink-0 flex items-center justify-center">
                          {blog.cover_image ? (
                            <Image src={blog.cover_image} alt={blog.title} fill sizes="44px" className="object-cover" />
                          ) : (
                            <ImageIcon size={15} className="text-[#9C948A]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#1C1917] truncate">{blog.title}</p>
                          <p className="text-xs text-[#68625B] truncate">
                            {blog.excerpt || `/blog/${blog.slug}`}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <AdminStatusBadge
                        label={blog.is_published ? 'Published' : 'Draft'}
                        tone={blog.is_published ? 'success' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-sm text-[#68625B] whitespace-nowrap">
                      {blog.published_at
                        ? new Date(blog.published_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(blog)}
                        className="p-2 border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] inline-flex cursor-pointer"
                        aria-label={`Edit ${blog.title}`}
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteBlog(blog.id, blog.title)}
                        disabled={deletingBlogId === blog.id}
                        className="p-2 border border-[#E8E2DA] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-[#68625B] rounded-lg inline-flex cursor-pointer disabled:opacity-50"
                        aria-label={`Delete ${blog.title}`}
                      >
                        {deletingBlogId === blog.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <SlideOverDrawer
        isOpen={drawerOpen}
        onClose={() => !loading && setDrawerOpen(false)}
        title={isEdit ? 'Edit post' : 'New post'}
        subtitle={isEdit ? editItem?.title : 'Write a helpful guide for your store journal.'}
        size="xl"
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
              {isEdit ? 'Save changes' : 'Save post'}
            </button>
          </>
        }
      >
        <form
          id={formId}
          key={editItem?.id || 'new-blog'}
          onSubmit={async (e) => {
            const ok = await handleBlogSubmit(e, isEdit);
            if (ok) setDrawerOpen(false);
          }}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={editItem!.id} />}

          <AdminCard padding="md" className="space-y-4">
            <div>
              <label className={LABEL_CLASS}>Post title *</label>
              <input
                type="text"
                name="title"
                required
                defaultValue={editItem?.title || ''}
                placeholder="e.g., Simple skincare routine for humid Mumbai weather"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Short summary</label>
              <input
                type="text"
                name="excerpt"
                defaultValue={editItem?.excerpt || ''}
                placeholder="One sentence shown on the journal listing page"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Article content *</label>
              <textarea
                name="content"
                required
                rows={9}
                defaultValue={editItem?.content || ''}
                placeholder="Write your article here…"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <ImageUploader
                label="Cover image"
                folder="blogs"
                currentValue={uploadedCover}
                onChange={setUploadedCover}
              />
              <input type="hidden" name="coverImage" value={uploadedCover} />
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] cursor-pointer pt-1">
              <input
                type="checkbox"
                name="isPublished"
                value="true"
                defaultChecked={editItem ? editItem.is_published : false}
                className="rounded border-[#E8E2DA] accent-[#8F6E47]"
              />
              Publish on store
            </label>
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
              fallbackTitle={editItem?.title || 'Skincare Guide'}
              fallbackDescription={editItem?.excerpt || editItem?.title || 'Skincare tips from Beauty Looks Mumbai.'}
              urlPath={editItem ? `/blog/${editItem.slug}` : '/blog/new-guide'}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={LABEL_CLASS}>Target search phrase (optional)</label>
                  <input
                    type="text"
                    name="primaryKeyword"
                    defaultValue={editItem?.primary_keyword || ''}
                    placeholder="e.g., best facial kit oily skin"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Related category link (optional)</label>
                  <input
                    type="text"
                    name="relatedCategorySlug"
                    defaultValue={editItem?.related_category_slug || ''}
                    placeholder="e.g., facial-kits"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </SeoEditorCard>
          </CollapsibleSection>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
