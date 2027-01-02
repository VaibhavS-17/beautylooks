'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { Search, Plus, Image as ImageIcon, Edit, Trash2, Loader2, X, Download, Filter } from 'lucide-react';
import { formatPrice } from '@/lib/data';
import MultiMediaUploader from '@/components/admin/MultiMediaUploader';
import SeoEditorCard from '@/components/admin/SeoEditorCard';
import AdminConfirmationModal from '../components/AdminConfirmationModal';
import { exportToCsv } from '../utils/exportToCsv';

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
  handleProductSubmit: (e: React.FormEvent<HTMLFormElement>, isEdit: boolean) => Promise<void>;
  loading: boolean;
}

export default function ProductsTab({
  products,
  categories,
  brands,
  deletingProductId,
  handleDeleteProduct,
  handleProductSubmit,
  loading
}: ProductsTabProps) {
  const searchParams = useSearchParams();
  const [productSearch, setProductSearch] = useState('');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [editProductItem, setEditProductItem] = useState<AdminProduct | null>(null);
  const [productMediaUrls, setProductMediaUrls] = useState<string[]>([]);
  const [imageAltsList, setImageAltsList] = useState<string[]>([]);
  const [faqsList, setFaqsList] = useState<Array<{ question: string; answer: string }>>([]);
  const [modalTab, setModalTab] = useState<'general' | 'media' | 'faqs' | 'seo'>('general');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Confirmation Modal State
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

  const filteredProducts = products.filter(p => {
    const matchesSearch = 
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.brand.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.category.toLowerCase().includes(productSearch.toLowerCase());
    const matchesStock = showLowStockOnly ? p.stockQuantity < 5 : true;
    const matchesCategory = categoryFilter === 'all' || p.categoryId === categoryFilter;
    const matchesBrand = brandFilter === 'all' || p.brandId === brandFilter;
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? p.isActive : !p.isActive);

    return matchesSearch && matchesStock && matchesCategory && matchesBrand && matchesStatus;
  });

  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const requestDeleteProduct = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Product',
      message: `Are you sure you want to permanently delete "${name}"? This action cannot be undone.`,
      action: async () => {
        setIsModalLoading(true);
        await handleDeleteProduct(id);
        setIsModalLoading(false);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleExportCsv = () => {
    const headers = ['Product ID', 'Name', 'Slug', 'Brand', 'Category', 'Price (INR)', 'Sale Price (INR)', 'Stock Quantity', 'Status', 'Featured', 'Skin Type'];
    const rows = filteredProducts.map(p => [
      p.id,
      p.name,
      p.slug,
      p.brand,
      p.category,
      p.price,
      p.salePrice || '',
      p.stockQuantity,
      p.isActive ? 'Active' : 'Draft',
      p.isFeatured ? 'Yes' : 'No',
      p.skinType
    ]);
    exportToCsv('beautylooks_products', headers, rows);
  };

  return (
    <div className="space-y-6 animate-fade-in text-left">
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        isDanger={true}
        isLoading={isModalLoading}
        onConfirm={confirmModal.action}
        onClose={() => !isModalLoading && setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display">Products Catalog</h2>
          <p className="text-sm text-[#8A8177]">Manage product details, multi-image galleries, categories, and inventory.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 bg-white border border-[#EFECE6] hover:bg-stone-50 rounded-xl text-xs font-semibold text-[#1C1917] flex items-center gap-2 shadow-2xs transition-colors"
          >
            <Download size={14} />
            <span>Export CSV ({filteredProducts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setProductMediaUrls([]);
              setImageAltsList([]);
              setFaqsList([]);
              setModalTab('general');
              setIsAddProductOpen(true);
            }}
            className="px-4 py-2 bg-[#CA8A04] text-white rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] transition-all flex items-center space-x-1.5 shadow-sm cursor-pointer"
          >
            <Plus size={14} />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#EFECE6] shadow-2xs flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A8177]" />
          <input
            type="text"
            placeholder="Search by Name, Brand, or Category..."
            value={productSearch}
            onChange={e => { setProductSearch(e.target.value); setCurrentPage(1); }}
            className="pl-9 pr-4 py-2 border border-[#EFECE6] rounded-xl text-xs focus:outline-none focus:border-[#CA8A04] bg-white w-full shadow-2xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showLowStockOnly && (
            <div className="flex items-center gap-1.5 bg-red-100 text-red-700 px-3 py-1.5 rounded-xl text-xs font-semibold border border-red-200">
              <span>⚠️ Low Stock</span>
              <button
                type="button"
                onClick={() => {
                  setShowLowStockOnly(false);
                  setCurrentPage(1);
                  const url = new URL(window.location.href);
                  url.searchParams.delete('filter');
                  window.history.pushState({}, '', url.toString());
                }}
                className="hover:bg-red-200 rounded-full p-0.5 transition-colors"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-[#FBF9F6] px-3 py-1.5 rounded-xl border border-[#EFECE6]">
            <Filter size={13} className="text-[#8A8177]" />
            <select
              value={categoryFilter}
              onChange={e => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs font-semibold outline-none cursor-pointer text-[#1C1917]"
            >
              <option value="all">All Categories</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-[#FBF9F6] px-3 py-1.5 rounded-xl border border-[#EFECE6]">
            <select
              value={brandFilter}
              onChange={e => { setBrandFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs font-semibold outline-none cursor-pointer text-[#1C1917]"
            >
              <option value="all">All Brands</option>
              {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-[#FBF9F6] px-3 py-1.5 rounded-xl border border-[#EFECE6]">
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs font-semibold outline-none cursor-pointer text-[#1C1917]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          {(productSearch || categoryFilter !== 'all' || brandFilter !== 'all' || statusFilter !== 'all' || showLowStockOnly) && (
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
              className="text-xs text-[#CA8A04] font-semibold px-2 hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#EFECE6] rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead>
            <tr className="bg-[#FBF9F6] border-b border-[#EFECE6] uppercase font-bold text-[#8A8177] tracking-wider">
              <th className="p-4">Item Details</th>
              <th className="p-4">Media</th>
              <th className="p-4">Price</th>
              <th className="p-4">Stock</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE6]">
            {paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#8C8885]">No products match search filter.</td>
              </tr>
            ) : (
              paginatedProducts.map(product => (
                <tr key={product.id} className="hover:bg-[#FBF9F6]/50">
                  <td className="p-4 flex items-center space-x-3">
                    <div className="w-12 h-12 bg-[#FBF9F6] border border-[#EFECE6] rounded-xl overflow-hidden relative shrink-0 flex items-center justify-center">
                      {product.images && product.images[0] ? (
                        <Image src={product.images[0]} alt={product.name} fill sizes="100px" className="object-cover" />
                      ) : (
                        <ImageIcon size={16} className="text-[#8C8885]" />
                      )}
                    </div>
                    <div>
                      <span className="font-semibold block text-sm">{product.name}</span>
                      <span className="text-[10px] text-[#8C8885] uppercase tracking-wider block">{product.brand} · {product.category}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <span className="px-2 py-1 rounded bg-[#FBF9F6] border border-[#EFECE6] text-[10px] font-bold text-[#5C554D] flex items-center gap-1 w-max">
                      <ImageIcon size={12} /> {product.images?.length || 0} Files
                    </span>
                  </td>
                  <td className="p-4">
                    {product.salePrice ? (
                      <div className="flex flex-col">
                        <span className="text-[#CA8A04] font-bold text-xs">Sale: {formatPrice(product.salePrice)}</span>
                        <span className="text-[10px] text-[#8C8885] font-light">Reg: {formatPrice(product.price)}</span>
                      </div>
                    ) : (
                      <div className="flex flex-col">
                        <span className="text-[#1C1917] font-semibold text-xs">{formatPrice(product.price)}</span>
                        <span className="text-[10px] text-[#8C8885] font-light">No Sale</span>
                      </div>
                    )}
                  </td>
                  <td className="p-4">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      product.stockQuantity > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}>
                      {product.stockQuantity} Left
                    </span>
                  </td>
                  <td className="p-4">
                    <span className={`text-[10px] font-bold uppercase ${product.isActive ? 'text-emerald-600' : 'text-[#8C8885]'}`}>
                      {product.isActive ? 'Active' : 'Draft'}
                    </span>
                  </td>
                  <td className="p-4 text-right space-x-2">
                    <button
                      onClick={() => {
                        setProductMediaUrls(product.images || []);
                        setImageAltsList(product.imageAlts || []);
                        setFaqsList(product.faqs || []);
                        setModalTab('general');
                        setEditProductItem(product);
                      }}
                      className="p-1.5 border border-[#EFECE6] hover:border-[#CA8A04] hover:text-[#CA8A04] rounded-lg transition-colors inline-block bg-white"
                      title="Edit Product"
                    >
                      <Edit size={14} />
                    </button>
                    <button
                      onClick={() => requestDeleteProduct(product.id, product.name)}
                      className="p-1.5 border border-red-100 hover:border-red-600 hover:text-red-600 text-red-400 rounded-lg transition-colors inline-block bg-white"
                      title="Delete Product"
                    >
                      {deletingProductId === product.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 bg-[#FBF9F6] border-t border-[#EFECE6] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="text-[#8A8177]">
            Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length} products
          </span>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              className="px-3 py-1.5 rounded-lg border border-[#EFECE6] bg-white hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold transition-colors"
            >
              Previous
            </button>
            <span className="px-3 font-semibold text-[#1C1917]">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              className="px-3 py-1.5 rounded-lg border border-[#EFECE6] bg-white hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ADD PRODUCT MODAL */}
      {isAddProductOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFECE6] w-[calc(100%-2rem)] max-w-3xl rounded-2xl shadow-2xl overflow-hidden text-left flex flex-col max-h-[90vh] animate-fade-in">
            <div className="p-6 border-b border-[#EFECE6] flex justify-between items-center bg-[#FBF9F6]">
              <div>
                <h3 className="font-display font-semibold text-lg text-[#1C1917]">Add New Catalog Product</h3>
                <p className="text-[10px] text-[#8C8885] uppercase tracking-wider mt-0.5">Upload product images/videos and enter inventory details</p>
              </div>
              <button onClick={() => setIsAddProductOpen(false)} className="text-[#8C8885] hover:text-[#1C1917] p-1.5 rounded-full hover:bg-[#EFECE6]/50">
                <X size={16} />
              </button>
            </div>

            {/* Tab Navigation */}
            <div className="flex border-b border-[#EFECE6] bg-[#FBF9F6] px-6 gap-1 overflow-x-auto">
              {[
                { id: 'general' as const, label: 'General Info' },
                { id: 'media' as const, label: `Media (${productMediaUrls.length})` },
                { id: 'faqs' as const, label: `FAQs (${faqsList.length})` },
                { id: 'seo' as const, label: 'SEO & Details' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalTab(tab.id)}
                  className={`py-3 px-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-all ${
                    modalTab === tab.id ? 'border-[#CA8A04] text-[#1C1917]' : 'border-transparent text-[#8A8177] hover:text-[#1C1917]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={async (e) => {
              await handleProductSubmit(e, false);
              setIsAddProductOpen(false);
            }} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Tab: General Info */}
              <div className={modalTab === 'general' ? '' : 'hidden'}>
                <div className="space-y-4">
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Product Name *</label>
                    <input type="text" name="name" required placeholder="e.g. Oxylife Face Facial Kit" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Price (₹) *</label>
                      <input type="number" name="price" required min="0" placeholder="1200" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Sale Price (₹)</label>
                      <input type="number" name="salePrice" min="0" placeholder="999" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Category</label>
                      <select name="categoryId" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white">
                        <option value="">No Category</option>
                        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Brand</label>
                      <select name="brandId" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white">
                        <option value="">No Brand</option>
                        {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Skin Type</label>
                      <select name="skinType" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white">
                        <option value="all">All Skin Types</option>
                        <option value="oily">Oily</option>
                        <option value="dry">Dry</option>
                        <option value="combination">Combination</option>
                        <option value="sensitive">Sensitive</option>
                      </select>
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Stock Count</label>
                      <input type="number" name="stockQuantity" defaultValue="15" min="0" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                    </div>
                  </div>

                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Short Tagline</label>
                    <input type="text" name="shortDescription" placeholder="Brief summary of benefits" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Full Description *</label>
                    <textarea name="description" required rows={3} placeholder="Full product details..." className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                  </div>

                  <div className="flex items-center space-x-6 pt-2">
                    <div className="flex items-center space-x-2">
                      <input type="checkbox" name="isFeatured" value="true" id="isFeaturedAdd" defaultChecked className="rounded border-border text-[#CA8A04] focus:ring-[#CA8A04]" />
                      <label htmlFor="isFeaturedAdd" className="text-xs text-[#5C554D] cursor-pointer select-none">Featured Product</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input type="checkbox" name="isActive" value="true" id="isActiveAdd" defaultChecked className="rounded border-border text-[#CA8A04] focus:ring-[#CA8A04]" />
                      <label htmlFor="isActiveAdd" className="text-xs text-[#5C554D] cursor-pointer select-none">Active & Visible</label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tab: Media (Add) */}
              <div className={modalTab === 'media' ? 'space-y-4' : 'hidden'}>
                <MultiMediaUploader
                  label="Product Images & Videos"
                  folder="products"
                  currentValues={productMediaUrls}
                  onChange={setProductMediaUrls}
                  maxFiles={8}
                  acceptVideo={true}
                  required
                />
                {productMediaUrls.length > 0 && (
                  <div className="space-y-2 p-3 bg-[#FBF9F6] border border-[#EFECE6] rounded-xl">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D]">
                      Photo Alt Text (Helps Google Image Search)
                    </p>
                    {productMediaUrls.map((_, idx) => (
                      <input
                        key={idx}
                        type="text"
                        placeholder={`Image ${idx + 1} description (e.g. Lotus Gold Facial Kit box front)`}
                        value={imageAltsList[idx] || ''}
                        onChange={(e) => {
                          const next = [...imageAltsList];
                          next[idx] = e.target.value;
                          setImageAltsList(next);
                        }}
                        className="w-full text-xs py-2 px-3 border border-[#EFECE6] rounded-lg focus:border-[#CA8A04] outline-none bg-white"
                      />
                    ))}
                  </div>
                )}
                <input
                  type="hidden"
                  name="imageAlts"
                  value={JSON.stringify(productMediaUrls.map((_, i) => (imageAltsList[i] || '').trim()))}
                />
              </div>

              {/* Tab: SEO & Details (Add) */}
              <div className={modalTab === 'seo' ? 'space-y-4' : 'hidden'}>
                <SeoEditorCard
                  fallbackTitle="Product Name — ₹Price"
                  fallbackDescription="Buy genuine skincare and facial kits online in India with fast delivery from Mumbai."
                  urlPath="/products/new-product"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        SKU Code (Optional)
                      </label>
                      <input
                        type="text"
                        name="sku"
                        placeholder="e.g. BLM-LOT-GOLD-250"
                        className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        Barcode / GTIN / EAN (Optional)
                      </label>
                      <input
                        type="text"
                        name="gtin"
                        pattern="[0-9]{8,14}"
                        title="8 to 14 digit barcode number"
                        placeholder="e.g. 8901234567890"
                        className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        HSN Code (Optional)
                      </label>
                      <input
                        type="text"
                        name="hsnCode"
                        maxLength={8}
                        placeholder="Default: 3304"
                        className="w-full text-sm font-mono uppercase placeholder:normal-case placeholder:font-sans py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        GST Rate % (Optional)
                      </label>
                      <input
                        type="number"
                        name="gstRate"
                        min={0}
                        max={28}
                        step="0.01"
                        placeholder="Default: 18"
                        className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                  </div>
                </SeoEditorCard>

                <div className="space-y-3">
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                      Key Ingredients (Optional)
                    </label>
                    <textarea
                      name="ingredients"
                      rows={2}
                      placeholder="e.g. Niacinamide, Hyaluronic Acid, 24K Gold Dust, Aloe Vera..."
                      className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
                    />
                  </div>
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                      How to Use (Optional)
                    </label>
                    <textarea
                      name="howToUse"
                      rows={2}
                      placeholder="Step-by-step usage instructions..."
                      className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
                    />
                  </div>
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                      Key Benefits (Optional)
                    </label>
                    <textarea
                      name="benefits"
                      rows={2}
                      placeholder="One benefit per line (e.g. Brightens dull skin, Deeply hydrates pores)..."
                      className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Tab: FAQs */}
              <div className={modalTab === 'faqs' ? '' : 'hidden'}>
                <div className="space-y-3">
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 leading-relaxed">
                    <span>💡 <strong>Storewide Common FAQs Fallback:</strong> If left blank, this product automatically displays the storewide Common FAQs configured in the <strong>Common FAQs</strong> sidebar tab.</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D]">Product FAQs (Optional)</label>
                    <button
                      type="button"
                      onClick={() => setFaqsList([...faqsList, { question: '', answer: '' }])}
                      className="text-[10px] font-bold uppercase tracking-wider text-[#CA8A04] hover:text-[#1C1917] transition-colors flex items-center gap-1"
                    >
                      <Plus size={12} /> Add FAQ
                    </button>
                  </div>
                  {faqsList.map((faq, idx) => (
                    <div key={idx} className="p-3 bg-[#FBF9F6] border border-[#EFECE6] rounded-xl space-y-2 relative">
                      <input
                        type="text"
                        placeholder="Question (e.g. How often should I use this?)"
                        value={faq.question}
                        onChange={(e) => {
                          const updated = [...faqsList];
                          updated[idx] = { ...updated[idx], question: e.target.value };
                          setFaqsList(updated);
                        }}
                        className="w-full text-xs py-2 px-3 border border-[#EFECE6] rounded-lg focus:border-[#CA8A04] outline-none bg-white"
                      />
                      <textarea
                        placeholder="Answer..."
                        rows={2}
                        value={faq.answer}
                        onChange={(e) => {
                          const updated = [...faqsList];
                          updated[idx] = { ...updated[idx], answer: e.target.value };
                          setFaqsList(updated);
                        }}
                        className="w-full text-xs py-2 px-3 border border-[#EFECE6] rounded-lg focus:border-[#CA8A04] outline-none bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setFaqsList(faqsList.filter((_, i) => i !== idx))}
                        className="text-red-500 text-[10px] font-bold uppercase tracking-wider hover:text-red-700"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <input type="hidden" name="faqs" value={JSON.stringify(faqsList.filter(f => f.question.trim() && f.answer.trim()))} />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-[#EFECE6]">
                <button type="button" onClick={() => setIsAddProductOpen(false)} className="px-5 py-2.5 border border-[#EFECE6] rounded-xl text-xs font-semibold hover:bg-[#FBF9F6]">Cancel</button>
                <button type="submit" disabled={loading} className="bg-[#CA8A04] hover:bg-[#1C1917] text-white px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-md transition-all">
                  {loading && <Loader2 size={12} className="animate-spin" />}
                  <span>Save Product</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PRODUCT MODAL */}
      {editProductItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFECE6] w-[calc(100%-2rem)] max-w-3xl rounded-2xl shadow-2xl overflow-hidden text-left flex flex-col max-h-[90vh] animate-fade-in">
            <div className="p-6 border-b border-[#EFECE6] flex justify-between items-center bg-[#FBF9F6]">
              <div>
                <h3 className="font-display font-semibold text-lg text-[#1C1917]">Edit Product Details</h3>
                <p className="text-[10px] text-[#8C8885] uppercase tracking-wider mt-0.5">Modify properties of {editProductItem.name}</p>
              </div>
              <button onClick={() => setEditProductItem(null)} className="text-[#8C8885] hover:text-[#1C1917] p-1.5 rounded-full hover:bg-[#EFECE6]/50">
                <X size={16} />
              </button>
            </div>

            {/* Tab Navigation */}
            <div className="flex border-b border-[#EFECE6] bg-[#FBF9F6] px-6 gap-1 overflow-x-auto">
              {[
                { id: 'general' as const, label: 'General Info' },
                { id: 'media' as const, label: `Media (${productMediaUrls.length})` },
                { id: 'faqs' as const, label: `FAQs (${faqsList.length})` },
                { id: 'seo' as const, label: 'SEO & Details' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalTab(tab.id)}
                  className={`py-3 px-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-all ${
                    modalTab === tab.id ? 'border-[#CA8A04] text-[#1C1917]' : 'border-transparent text-[#8A8177] hover:text-[#1C1917]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={async (e) => {
              await handleProductSubmit(e, true);
              setEditProductItem(null);
            }} className="flex-1 overflow-y-auto p-6 space-y-6">
              <input type="hidden" name="id" value={editProductItem.id} />

              {/* Tab: General Info */}
              <div className={modalTab === 'general' ? '' : 'hidden'}>
                <div className="space-y-4">
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Product Name *</label>
                    <input type="text" name="name" defaultValue={editProductItem.name} required className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Price (₹) *</label>
                      <input type="number" name="price" defaultValue={editProductItem.price} required min="0" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Sale Price (₹)</label>
                      <input type="number" name="salePrice" defaultValue={editProductItem.salePrice || ''} min="0" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Category</label>
                      <select name="categoryId" defaultValue={editProductItem.categoryId || ''} className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white">
                        <option value="">No Category</option>
                        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Brand</label>
                      <select name="brandId" defaultValue={editProductItem.brandId || ''} className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white">
                        <option value="">No Brand</option>
                        {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Skin Type</label>
                      <select name="skinType" defaultValue={editProductItem.skinType} className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white">
                        <option value="all">All Skin Types</option>
                        <option value="oily">Oily</option>
                        <option value="dry">Dry</option>
                        <option value="combination">Combination</option>
                        <option value="sensitive">Sensitive</option>
                      </select>
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Stock Count</label>
                      <input type="number" name="stockQuantity" defaultValue={editProductItem.stockQuantity} min="0" className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                    </div>
                  </div>

                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Short Tagline</label>
                    <input type="text" name="shortDescription" defaultValue={editProductItem.shortDescription || ''} className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Full Description *</label>
                    <textarea name="description" defaultValue={editProductItem.description} required rows={3} className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" />
                  </div>

                  <div className="flex items-center space-x-6 pt-2">
                    <div className="flex items-center space-x-2">
                      <input type="checkbox" name="isFeatured" value="true" id="isFeaturedEdit" defaultChecked={editProductItem.isFeatured} className="rounded border-border text-[#CA8A04] focus:ring-[#CA8A04]" />
                      <label htmlFor="isFeaturedEdit" className="text-xs text-[#5C554D] cursor-pointer select-none">Featured Product</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input type="checkbox" name="isActive" value="true" id="isActiveEdit" defaultChecked={editProductItem.isActive} className="rounded border-border text-[#CA8A04] focus:ring-[#CA8A04]" />
                      <label htmlFor="isActiveEdit" className="text-xs text-[#5C554D] cursor-pointer select-none">Active & Visible</label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tab: Media (Edit) */}
              <div className={modalTab === 'media' ? 'space-y-4' : 'hidden'}>
                <MultiMediaUploader
                  label="Product Images & Videos"
                  folder="products"
                  currentValues={productMediaUrls}
                  onChange={setProductMediaUrls}
                  maxFiles={8}
                  acceptVideo={true}
                  required
                />
                {productMediaUrls.length > 0 && (
                  <div className="space-y-2 p-3 bg-[#FBF9F6] border border-[#EFECE6] rounded-xl">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D]">
                      Photo Alt Text (Helps Google Image Search)
                    </p>
                    {productMediaUrls.map((_, idx) => (
                      <input
                        key={idx}
                        type="text"
                        placeholder={`Image ${idx + 1} description (e.g. ${editProductItem.name} front view)`}
                        value={imageAltsList[idx] || ''}
                        onChange={(e) => {
                          const next = [...imageAltsList];
                          next[idx] = e.target.value;
                          setImageAltsList(next);
                        }}
                        className="w-full text-xs py-2 px-3 border border-[#EFECE6] rounded-lg focus:border-[#CA8A04] outline-none bg-white"
                      />
                    ))}
                  </div>
                )}
                <input
                  type="hidden"
                  name="imageAlts"
                  value={JSON.stringify(productMediaUrls.map((_, i) => (imageAltsList[i] || '').trim()))}
                />
              </div>

              {/* Tab: SEO & Details (Edit) */}
              <div className={modalTab === 'seo' ? 'space-y-4' : 'hidden'}>
                <SeoEditorCard
                  key={editProductItem.id}
                  initialMetaTitle={editProductItem.metaTitle}
                  initialMetaDescription={editProductItem.metaDescription}
                  fallbackTitle={`${editProductItem.name} — ₹${editProductItem.salePrice || editProductItem.price}`}
                  fallbackDescription={
                    editProductItem.shortDescription ||
                    editProductItem.description ||
                    `Buy genuine ${editProductItem.name} online at Beauty Looks Mumbai.`
                  }
                  urlPath={`/products/${editProductItem.slug}`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        SKU Code (Optional)
                      </label>
                      <input
                        type="text"
                        name="sku"
                        defaultValue={editProductItem.sku || ''}
                        placeholder="e.g. BLM-LOT-GOLD-250"
                        className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        Barcode / GTIN / EAN (Optional)
                      </label>
                      <input
                        type="text"
                        name="gtin"
                        defaultValue={editProductItem.gtin || ''}
                        pattern="[0-9]{8,14}"
                        title="8 to 14 digit barcode number"
                        placeholder="e.g. 8901234567890"
                        className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        HSN Code (Optional)
                      </label>
                      <input
                        type="text"
                        name="hsnCode"
                        defaultValue={editProductItem.hsnCode || ''}
                        maxLength={8}
                        placeholder="Default: 3304"
                        className="w-full text-sm font-mono uppercase placeholder:normal-case placeholder:font-sans py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                        GST Rate % (Optional)
                      </label>
                      <input
                        type="number"
                        name="gstRate"
                        defaultValue={editProductItem.gstRate ?? ''}
                        min={0}
                        max={28}
                        step="0.01"
                        placeholder="Default: 18"
                        className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
                      />
                    </div>
                  </div>
                </SeoEditorCard>

                <div className="space-y-3">
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                      Key Ingredients (Optional)
                    </label>
                    <textarea
                      name="ingredients"
                      defaultValue={editProductItem.ingredients || ''}
                      rows={2}
                      placeholder="e.g. Niacinamide, Hyaluronic Acid, 24K Gold Dust, Aloe Vera..."
                      className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
                    />
                  </div>
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                      How to Use (Optional)
                    </label>
                    <textarea
                      name="howToUse"
                      defaultValue={editProductItem.howToUse || ''}
                      rows={2}
                      placeholder="Step-by-step usage instructions..."
                      className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
                    />
                  </div>
                  <div className="flex flex-col">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                      Key Benefits (Optional)
                    </label>
                    <textarea
                      name="benefits"
                      defaultValue={editProductItem.benefits || ''}
                      rows={2}
                      placeholder="One benefit per line (e.g. Brightens dull skin, Deeply hydrates pores)..."
                      className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Tab: FAQs */}
              <div className={modalTab === 'faqs' ? '' : 'hidden'}>
                <div className="space-y-3">
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 leading-relaxed">
                    <span>💡 <strong>Storewide Common FAQs Fallback:</strong> If left blank, this product automatically displays the storewide Common FAQs configured in the <strong>Common FAQs</strong> sidebar tab.</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D]">Product FAQs (Optional)</label>
                    <button
                      type="button"
                      onClick={() => setFaqsList([...faqsList, { question: '', answer: '' }])}
                      className="text-[10px] font-bold uppercase tracking-wider text-[#CA8A04] hover:text-[#1C1917] transition-colors flex items-center gap-1"
                    >
                      <Plus size={12} /> Add FAQ
                    </button>
                  </div>
                  {faqsList.map((faq, idx) => (
                    <div key={idx} className="p-3 bg-[#FBF9F6] border border-[#EFECE6] rounded-xl space-y-2 relative">
                      <input
                        type="text"
                        placeholder="Question (e.g. How often should I use this?)"
                        value={faq.question}
                        onChange={(e) => {
                          const updated = [...faqsList];
                          updated[idx] = { ...updated[idx], question: e.target.value };
                          setFaqsList(updated);
                        }}
                        className="w-full text-xs py-2 px-3 border border-[#EFECE6] rounded-lg focus:border-[#CA8A04] outline-none bg-white"
                      />
                      <textarea
                        placeholder="Answer..."
                        rows={2}
                        value={faq.answer}
                        onChange={(e) => {
                          const updated = [...faqsList];
                          updated[idx] = { ...updated[idx], answer: e.target.value };
                          setFaqsList(updated);
                        }}
                        className="w-full text-xs py-2 px-3 border border-[#EFECE6] rounded-lg focus:border-[#CA8A04] outline-none bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setFaqsList(faqsList.filter((_, i) => i !== idx))}
                        className="text-red-500 text-[10px] font-bold uppercase tracking-wider hover:text-red-700"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <input type="hidden" name="faqs" value={JSON.stringify(faqsList.filter(f => f.question.trim() && f.answer.trim()))} />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-[#EFECE6]">
                <button type="button" onClick={() => setEditProductItem(null)} className="px-5 py-2.5 border border-[#EFECE6] rounded-xl text-xs font-semibold hover:bg-[#FBF9F6]">Cancel</button>
                <button type="submit" disabled={loading} className="bg-[#CA8A04] hover:bg-[#1C1917] text-white px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-md transition-all">
                  {loading && <Loader2 size={12} className="animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
