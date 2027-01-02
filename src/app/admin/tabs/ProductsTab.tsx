'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  Plus,
  Image as ImageIcon,
  Edit,
  Trash2,
  Loader2,
  X,
  Download,
  MoreHorizontal,
  Package,
} from 'lucide-react';
import { formatPrice } from '@/lib/data';
import MultiMediaUploader from '@/components/admin/MultiMediaUploader';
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

interface ProductsTabProps {
  products: AdminProduct[];
  categories: CategoryItem[];
  brands: BrandItem[];
  deletingProductId: string | null;
  handleDeleteProduct: (id: string) => Promise<void>;
  handleProductSubmit: (e: React.FormEvent<HTMLFormElement>, isEdit: boolean) => Promise<boolean>;
  loading: boolean;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'text-xs font-medium text-[#1C1917] mb-1';

export default function ProductsTab({
  products,
  categories,
  brands,
  deletingProductId,
  handleDeleteProduct,
  handleProductSubmit,
  loading,
}: ProductsTabProps) {
  const searchParams = useSearchParams();
  const [productSearch, setProductSearch] = useState('');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [productMediaUrls, setProductMediaUrls] = useState<string[]>([]);
  const [imageAltsList, setImageAltsList] = useState<string[]>([]);
  const [faqsList, setFaqsList] = useState<Array<{ question: string; answer: string }>>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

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

  useEffect(() => {
    setShowLowStockOnly(searchParams.get('filter') === 'low-stock');
  }, [searchParams]);

  const openAddDrawer = () => {
    setEditingProduct(null);
    setProductMediaUrls([]);
    setImageAltsList([]);
    setFaqsList([]);
    setDrawerOpen(true);
  };

  const openEditDrawer = (product: AdminProduct) => {
    setEditingProduct(product);
    setProductMediaUrls(product.images || []);
    setImageAltsList(product.imageAlts || []);
    setFaqsList(product.faqs || []);
    setDrawerOpen(true);
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchesStock = showLowStockOnly ? p.stockQuantity < 5 : true;
      const matchesCategory = categoryFilter === 'all' || p.categoryId === categoryFilter;
      const matchesBrand = brandFilter === 'all' || p.brandId === brandFilter;
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? p.isActive : !p.isActive);

      return matchesSearch && matchesStock && matchesCategory && matchesBrand && matchesStatus;
    });
  }, [products, productSearch, showLowStockOnly, categoryFilter, brandFilter, statusFilter]);

  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const requestDeleteProduct = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete product?',
      message: `Are you sure you want to remove "${name}" from your store? This cannot be undone.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDeleteProduct(id);
        setIsModalLoading(false);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Product ID',
      'Name',
      'Brand',
      'Category',
      'Price (INR)',
      'Sale Price (INR)',
      'Stock',
      'Visibility',
      'Featured',
      'Skin Type',
    ];
    const rows = filteredProducts.map((p) => [
      p.id,
      p.name,
      p.brand,
      p.category,
      p.price,
      p.salePrice || '',
      p.stockQuantity,
      p.isActive ? 'Live' : 'Hidden',
      p.isFeatured ? 'Yes' : 'No',
      p.skinType,
    ]);
    exportToCsv('beautylooks_products', headers, rows);
  };

  const isEdit = Boolean(editingProduct);
  const formId = 'admin-product-form';

  const stockTone = (qty: number) => {
    if (qty <= 0) return 'danger' as const;
    if (qty < 5) return 'warning' as const;
    return 'success' as const;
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
        title="Products"
        description="Add items, update prices and stock, and control what shows on your store."
        actions={
          <>
            <ActionMenu
              ariaLabel="Product options"
              trigger={<MoreHorizontal size={17} />}
              buttonClassName="p-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors cursor-pointer"
              items={[
                {
                  label: `Export CSV (${filteredProducts.length})`,
                  icon: <Download size={15} />,
                  onClick: handleExportCsv,
                },
              ]}
            />
            <button
              type="button"
              onClick={openAddDrawer}
              className="px-4 py-2 bg-[#8F6E47] hover:bg-[#785B38] text-white rounded-lg text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={16} />
              Add product
            </button>
          </>
        }
      />

      {/* Search & Filter Row */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9C948A]" />
          <input
            type="text"
            placeholder="Search by name, brand, or category…"
            value={productSearch}
            onChange={(e) => {
              setProductSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9 pr-4 py-2 border border-[#E8E2DA] rounded-lg text-sm focus:outline-none focus:border-[#8F6E47] bg-white w-full text-[#1C1917] placeholder:text-[#9C948A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showLowStockOnly && (
            <button
              type="button"
              onClick={() => {
                setShowLowStockOnly(false);
                setCurrentPage(1);
                const url = new URL(window.location.href);
                url.searchParams.delete('filter');
                window.history.pushState({}, '', url.toString());
              }}
              className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer hover:bg-amber-100"
            >
              Low stock only
              <X size={13} />
            </button>
          )}

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 bg-white border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] focus:outline-none focus:border-[#8F6E47] cursor-pointer"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => {
              setBrandFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 bg-white border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] focus:outline-none focus:border-[#8F6E47] cursor-pointer"
          >
            <option value="all">All brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 bg-white border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] focus:outline-none focus:border-[#8F6E47] cursor-pointer"
          >
            <option value="all">All status</option>
            <option value="active">Live</option>
            <option value="draft">Hidden</option>
          </select>

          {(productSearch ||
            categoryFilter !== 'all' ||
            brandFilter !== 'all' ||
            statusFilter !== 'all' ||
            showLowStockOnly) && (
            <button
              type="button"
              onClick={() => {
                setProductSearch('');
                setCategoryFilter('all');
                setBrandFilter('all');
                setStatusFilter('all');
                setShowLowStockOnly(false);
                setCurrentPage(1);
              }}
              className="px-2 py-1.5 text-sm font-medium text-[#785B38] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Product List */}
      <AdminCard>
        {paginatedProducts.length === 0 ? (
          <AdminEmptyState
            icon={<Package size={20} />}
            title="No products match"
            description="Try clearing your search or filters, or add a new product."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B]">
                    <th className="px-5 py-3">Product</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2DA]">
                  {paginatedProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-[#FAF9F7] transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 bg-[#F5F3EF] border border-[#E8E2DA] rounded-lg overflow-hidden relative shrink-0 flex items-center justify-center">
                            {product.images?.[0] ? (
                              <Image
                                src={product.images[0]}
                                alt={product.name}
                                fill
                                sizes="44px"
                                className="object-cover"
                              />
                            ) : (
                              <ImageIcon size={15} className="text-[#9C948A]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#1C1917] truncate">{product.name}</p>
                            <p className="text-xs text-[#68625B] truncate">
                              {product.brand} · {product.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {product.salePrice ? (
                          <div>
                            <span className="font-semibold text-[#1C1917] tabular-nums">
                              {formatPrice(product.salePrice)}
                            </span>
                            <span className="ml-1.5 text-xs text-[#9C948A] line-through tabular-nums">
                              {formatPrice(product.price)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-medium text-[#1C1917] tabular-nums">
                            {formatPrice(product.price)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <AdminStatusBadge
                          label={product.stockQuantity <= 0 ? 'Out of stock' : `${product.stockQuantity} left`}
                          tone={stockTone(product.stockQuantity)}
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <AdminStatusBadge
                          label={product.isActive ? 'Live' : 'Hidden'}
                          tone={product.isActive ? 'success' : 'neutral'}
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditDrawer(product)}
                          className="p-2 border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] transition-colors inline-flex cursor-pointer"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteProduct(product.id, product.name)}
                          disabled={deletingProductId === product.id}
                          className="p-2 border border-[#E8E2DA] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-[#68625B] rounded-lg transition-colors inline-flex cursor-pointer disabled:opacity-50"
                          aria-label={`Delete ${product.name}`}
                        >
                          {deletingProductId === product.id ? (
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

            {/* Mobile Cards */}
            <ul className="md:hidden divide-y divide-[#E8E2DA]">
              {paginatedProducts.map((product) => (
                <li key={product.id} className="p-4 flex items-start gap-3">
                  <div className="w-12 h-12 bg-[#F5F3EF] border border-[#E8E2DA] rounded-lg overflow-hidden relative shrink-0 flex items-center justify-center">
                    {product.images?.[0] ? (
                      <Image
                        src={product.images[0]}
                        alt={product.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : (
                      <ImageIcon size={16} className="text-[#9C948A]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-sm text-[#1C1917] truncate">{product.name}</p>
                      <span className="font-semibold text-sm text-[#1C1917] shrink-0 tabular-nums">
                        {formatPrice(product.salePrice || product.price)}
                      </span>
                    </div>
                    <p className="text-xs text-[#68625B] truncate">
                      {product.brand} · {product.category}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5">
                        <AdminStatusBadge
                          label={product.stockQuantity <= 0 ? 'Out of stock' : `${product.stockQuantity} left`}
                          tone={stockTone(product.stockQuantity)}
                        />
                        <AdminStatusBadge
                          label={product.isActive ? 'Live' : 'Hidden'}
                          tone={product.isActive ? 'success' : 'neutral'}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditDrawer(product)}
                          className="p-1.5 border border-[#E8E2DA] rounded-lg text-[#1C1917]"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Edit size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteProduct(product.id, product.name)}
                          className="p-1.5 border border-[#E8E2DA] rounded-lg text-rose-700"
                          aria-label={`Delete ${product.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {/* Pagination */}
        {filteredProducts.length > pageSize && (
          <div className="px-4 py-3 bg-[#FAF9F7] border-t border-[#E8E2DA] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#68625B]">
            <span>
              Showing {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-[#1C1917] font-medium hover:bg-[#F5F3EF] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="px-2 font-medium text-[#1C1917]">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white text-[#1C1917] font-medium hover:bg-[#F5F3EF] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </AdminCard>

      {/* Unified Add / Edit Product Drawer */}
      <SlideOverDrawer
        isOpen={drawerOpen}
        onClose={() => !loading && setDrawerOpen(false)}
        title={isEdit ? 'Edit product' : 'Add product'}
        subtitle={
          isEdit
            ? editingProduct?.name
            : 'Fill in the basics below. Extra details are tucked away underneath.'
        }
        size="xl"
        footer={
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => setDrawerOpen(false)}
              className="px-4 py-2 border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] rounded-lg text-sm font-medium text-[#1C1917] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={loading}
              className="px-5 py-2 bg-[#8F6E47] hover:bg-[#785B38] text-white rounded-lg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              {isEdit ? 'Save changes' : 'Save product'}
            </button>
          </>
        }
      >
        <form
          id={formId}
          key={editingProduct?.id || 'new-product'}
          onSubmit={async (e) => {
            const ok = await handleProductSubmit(e, isEdit);
            if (ok) setDrawerOpen(false);
          }}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={editingProduct!.id} />}

          {/* Essentials */}
          <AdminCard padding="md" className="space-y-4">
            <h3 className="text-sm font-semibold text-[#1C1917]">Basic info</h3>

            <div className="flex flex-col">
              <label className={LABEL_CLASS}>Product name *</label>
              <input
                type="text"
                name="name"
                required
                defaultValue={editingProduct?.name || ''}
                placeholder="e.g., Oxylife Facial Kit"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Regular price (₹) *</label>
                <input
                  type="number"
                  name="price"
                  required
                  min="0"
                  defaultValue={editingProduct?.price ?? ''}
                  placeholder="1200"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Sale price (₹)</label>
                <input
                  type="number"
                  name="salePrice"
                  min="0"
                  defaultValue={editingProduct?.salePrice ?? ''}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Stock quantity</label>
                <input
                  type="number"
                  name="stockQuantity"
                  min="0"
                  defaultValue={editingProduct?.stockQuantity ?? 15}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Category</label>
                <select
                  name="categoryId"
                  defaultValue={editingProduct?.categoryId || ''}
                  className={INPUT_CLASS}
                >
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Brand</label>
                <select
                  name="brandId"
                  defaultValue={editingProduct?.brandId || ''}
                  className={INPUT_CLASS}
                >
                  <option value="">None</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Skin type</label>
                <select
                  name="skinType"
                  defaultValue={editingProduct?.skinType || 'all'}
                  className={INPUT_CLASS}
                >
                  <option value="all">All skin types</option>
                  <option value="oily">Oily</option>
                  <option value="dry">Dry</option>
                  <option value="combination">Combination</option>
                  <option value="sensitive">Sensitive</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col">
              <label className={LABEL_CLASS}>Short summary</label>
              <input
                type="text"
                name="shortDescription"
                defaultValue={editingProduct?.shortDescription || ''}
                placeholder="One line highlighting what it does"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col">
              <label className={LABEL_CLASS}>Description *</label>
              <textarea
                name="description"
                required
                rows={4}
                defaultValue={editingProduct?.description || ''}
                placeholder="Describe this product clearly for shoppers…"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="isActive"
                  value="true"
                  defaultChecked={editingProduct ? editingProduct.isActive : true}
                  className="rounded border-[#E8E2DA] accent-[#8F6E47]"
                />
                Show on store
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="isFeatured"
                  value="true"
                  defaultChecked={editingProduct ? editingProduct.isFeatured : false}
                  className="rounded border-[#E8E2DA] accent-[#8F6E47]"
                />
                Feature on homepage
              </label>
            </div>
          </AdminCard>

          {/* Photos & Videos */}
          <AdminCard padding="md" className="space-y-3">
            <h3 className="text-sm font-semibold text-[#1C1917]">Photos & videos</h3>
            <MultiMediaUploader
              label="Product gallery"
              folder="products"
              currentValues={productMediaUrls}
              onChange={setProductMediaUrls}
              maxFiles={8}
              acceptVideo
              required
            />
          </AdminCard>

          {/* Optional Details (Progressive Disclosure) */}
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#68625B] px-1">
              Optional details
            </p>

            <CollapsibleSection
              keepMounted
              title="Ingredients, usage & benefits"
              description="Shown in the product details tabs on your store"
            >
              <div className="space-y-3">
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>Key ingredients</label>
                  <textarea
                    name="ingredients"
                    rows={2}
                    defaultValue={editingProduct?.ingredients || ''}
                    placeholder="e.g., Niacinamide, Hyaluronic Acid, Aloe Vera"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>How to use</label>
                  <textarea
                    name="howToUse"
                    rows={2}
                    defaultValue={editingProduct?.howToUse || ''}
                    placeholder="Simple step-by-step instructions"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>Key benefits</label>
                  <textarea
                    name="benefits"
                    rows={2}
                    defaultValue={editingProduct?.benefits || ''}
                    placeholder="One benefit per line"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              keepMounted
              title="Tax & inventory codes"
              description="Leave blank to use your store defaults"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>Item code (SKU)</label>
                  <input
                    type="text"
                    name="sku"
                    defaultValue={editingProduct?.sku || ''}
                    placeholder="e.g., BLM-GOLD-250"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>Barcode (8–14 digits)</label>
                  <input
                    type="text"
                    name="gtin"
                    pattern="[0-9]{8,14}"
                    title="Enter an 8 to 14 digit barcode number"
                    defaultValue={editingProduct?.gtin || ''}
                    placeholder="e.g., 8901234567890"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>HSN code</label>
                  <input
                    type="text"
                    name="hsnCode"
                    maxLength={8}
                    defaultValue={editingProduct?.hsnCode || ''}
                    placeholder="Uses default (3304)"
                    className={`${INPUT_CLASS} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
                  />
                </div>
                <div className="flex flex-col">
                  <label className={LABEL_CLASS}>GST rate (%)</label>
                  <input
                    type="number"
                    name="gstRate"
                    min={0}
                    max={28}
                    step="0.01"
                    defaultValue={editingProduct?.gstRate ?? ''}
                    placeholder="Uses default (18%)"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              keepMounted
              title="Product FAQs"
              badge={faqsList.length > 0 ? `${faqsList.length}` : undefined}
              description="If left empty, your Common FAQs show automatically"
            >
              <div className="space-y-3">
                {faqsList.map((faq, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white border border-[#E8E2DA] rounded-lg space-y-2"
                  >
                    <input
                      type="text"
                      placeholder="Question"
                      value={faq.question}
                      onChange={(e) => {
                        const updated = [...faqsList];
                        updated[idx] = { ...updated[idx], question: e.target.value };
                        setFaqsList(updated);
                      }}
                      className={INPUT_CLASS}
                    />
                    <textarea
                      placeholder="Answer"
                      rows={2}
                      value={faq.answer}
                      onChange={(e) => {
                        const updated = [...faqsList];
                        updated[idx] = { ...updated[idx], answer: e.target.value };
                        setFaqsList(updated);
                      }}
                      className={INPUT_CLASS}
                    />
                    <button
                      type="button"
                      onClick={() => setFaqsList(faqsList.filter((_, i) => i !== idx))}
                      className="text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                    >
                      Remove question
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setFaqsList([...faqsList, { question: '', answer: '' }])}
                  className="px-3 py-1.5 rounded-lg border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] text-xs font-medium text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={13} />
                  Add question
                </button>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              keepMounted
              title="Google search preview"
              description="Optional — leave blank to use automatic text"
            >
              <SeoEditorCard
                embedded
                initialMetaTitle={editingProduct?.metaTitle}
                initialMetaDescription={editingProduct?.metaDescription}
                fallbackTitle={
                  editingProduct
                    ? `${editingProduct.name} — ₹${editingProduct.salePrice || editingProduct.price}`
                    : 'Product Name'
                }
                fallbackDescription={
                  editingProduct?.shortDescription ||
                  editingProduct?.description ||
                  'Buy genuine skincare and facial kits online in India with fast delivery from Mumbai.'
                }
                urlPath={editingProduct ? `/products/${editingProduct.slug}` : '/products/new-product'}
              />

              {productMediaUrls.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-medium text-[#1C1917]">
                    Short photo descriptions (for accessibility & Google Images)
                  </p>
                  {productMediaUrls.map((_, idx) => (
                    <input
                      key={idx}
                      type="text"
                      placeholder={`Photo ${idx + 1} description`}
                      value={imageAltsList[idx] || ''}
                      onChange={(e) => {
                        const next = [...imageAltsList];
                        next[idx] = e.target.value;
                        setImageAltsList(next);
                      }}
                      className={INPUT_CLASS}
                    />
                  ))}
                </div>
              )}
            </CollapsibleSection>
          </div>

          {/* Keep hidden inputs always mounted so collapsed sections submit their saved values */}
          <input
            type="hidden"
            name="faqs"
            value={JSON.stringify(faqsList.filter((f) => f.question.trim() && f.answer.trim()))}
          />
          <input
            type="hidden"
            name="imageAlts"
            value={JSON.stringify(productMediaUrls.map((_, i) => (imageAltsList[i] || '').trim()))}
          />
        </form>
      </SlideOverDrawer>
    </div>
  );
}
