'use client';

import React, { useState } from 'react';
import { Loader2, Save, Image as ImageIcon, Globe, FileText, MapPin } from 'lucide-react';
import MediaUploader from '@/components/admin/MediaUploader';
import { SelfDeliveryPincodeManager } from '@/components/admin/SelfDeliveryPincodeManager';
import { AdminCard, AdminPageHeader } from '@/components/admin/ui';

type SettingsSectionTab = 'banner' | 'contact' | 'tax' | 'delivery';

interface SettingsTabProps {
  siteSettings: {
    hero_title: string;
    hero_subtitle: string;
    hero_description: string;
    hero_image_url: string;
    hero_mobile_image_url?: string;
    hero_video_url?: string;
    hero_button_text: string;
    hero_button_link: string;
    common_faqs?: Array<{ question: string; answer: string }>;
    social_instagram?: string;
    social_facebook?: string;
    social_youtube?: string;
    business_address?: string;
    business_phone?: string;
    trade_name?: string;
    gstin?: string;
    seller_state?: string;
    seller_state_code?: string;
    default_hsn_code?: string;
    default_gst_rate?: number;
  };
  handleSettingsSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  loading: boolean;
  selfFulfilPincodes?: string[];
  selfFulfilEta?: string;
  onSelfFulfilUpdated?: (nextPincodes: string[], nextEta: string) => void;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'text-xs font-medium text-[#1C1917] mb-1';

export default function SettingsTab({
  siteSettings,
  handleSettingsSubmit,
  loading,
  selfFulfilPincodes = [],
  selfFulfilEta = '1-2 business days',
  onSelfFulfilUpdated = () => {},
}: SettingsTabProps) {
  const [activeTab, setActiveTab] = useState<SettingsSectionTab>('banner');
  const [uploadedHeroImg, setUploadedHeroImg] = useState(siteSettings.hero_image_url);
  const [uploadedHeroMobileImg, setUploadedHeroMobileImg] = useState(siteSettings.hero_mobile_image_url || '');
  const [uploadedHeroVideo, setUploadedHeroVideo] = useState(siteSettings.hero_video_url || '');

  const tabs: Array<{
    id: SettingsSectionTab;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
  }> = [
    { id: 'banner', label: 'Homepage banner', icon: ImageIcon },
    { id: 'contact', label: 'Business & social', icon: Globe },
    { id: 'tax', label: 'Tax & invoices', icon: FileText },
    { id: 'delivery', label: 'Local delivery', icon: MapPin },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <AdminPageHeader
        title="Store settings"
        description="Update your homepage banner, contact links, invoice details, and local Mumbai delivery areas."
      />

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#E8E2DA]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#8F6E47] text-[#1C1917]'
                  : 'border-transparent text-[#68625B] hover:text-[#1C1917]'
              }`}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Form tabs kept mounted so saving from any tab preserves all fields */}
      <form
        onSubmit={handleSettingsSubmit}
        className={activeTab === 'delivery' ? 'hidden' : 'max-w-3xl'}
      >
        <AdminCard padding="lg" className="space-y-6">
          {/* Tab: Homepage Banner */}
          <div className={activeTab === 'banner' ? 'space-y-5' : 'hidden'}>
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Homepage banner</h2>
              <p className="text-xs text-[#68625B] mt-0.5">
                The main headline, button, and background shown at the top of your store.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col md:col-span-2">
                <label className={LABEL_CLASS}>Main headline</label>
                <input
                  type="text"
                  name="heroTitle"
                  defaultValue={siteSettings.hero_title}
                  required
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col md:col-span-2">
                <label className={LABEL_CLASS}>Small label above headline</label>
                <input
                  type="text"
                  name="heroSubtitle"
                  defaultValue={siteSettings.hero_subtitle}
                  required
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col md:col-span-2">
                <label className={LABEL_CLASS}>Short description</label>
                <textarea
                  name="heroDescription"
                  defaultValue={siteSettings.hero_description}
                  required
                  rows={3}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Button text</label>
                <input
                  type="text"
                  name="heroButtonText"
                  defaultValue={siteSettings.hero_button_text}
                  required
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Where the button goes</label>
                <input
                  type="text"
                  name="heroButtonLink"
                  defaultValue={siteSettings.hero_button_link}
                  required
                  placeholder="/products"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-1">
                <MediaUploader
                  label="Banner image (desktop)"
                  helpText="Wide image (1920×1080), up to 5 MB"
                  folder="hero"
                  currentValue={uploadedHeroImg}
                  onChange={setUploadedHeroImg}
                  acceptTypes="image/*"
                  maxSizeMB={5}
                  required
                />
                <input type="hidden" name="heroImageUrl" value={uploadedHeroImg} />
              </div>

              <div className="md:col-span-1">
                <MediaUploader
                  label="Banner image (mobile)"
                  helpText="Tall image (1080×1920), up to 5 MB"
                  folder="hero"
                  currentValue={uploadedHeroMobileImg}
                  onChange={setUploadedHeroMobileImg}
                  acceptTypes="image/*"
                  maxSizeMB={5}
                />
                <input type="hidden" name="heroMobileImageUrl" value={uploadedHeroMobileImg} />
              </div>

              <div className="md:col-span-2">
                <MediaUploader
                  label="Background video (optional, desktop only)"
                  helpText="Replaces the desktop banner image if added. MP4/WebM, up to 50 MB."
                  folder="hero"
                  currentValue={uploadedHeroVideo}
                  onChange={setUploadedHeroVideo}
                  acceptTypes="video/*"
                  maxSizeMB={50}
                />
                <input type="hidden" name="heroVideoUrl" value={uploadedHeroVideo} />
              </div>
            </div>
          </div>

          {/* Tab: Business & Social */}
          <div className={activeTab === 'contact' ? 'space-y-5' : 'hidden'}>
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Business & social links</h2>
              <p className="text-xs text-[#68625B] mt-0.5">
                Optional details shown on invoices and used to verify your shop on Google.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col md:col-span-2">
                <label className={LABEL_CLASS}>Shop street address</label>
                <input
                  type="text"
                  name="businessAddress"
                  defaultValue={siteSettings.business_address || ''}
                  placeholder="e.g., Shop 12, Mulund West, Mumbai 400080"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Public phone number</label>
                <input
                  type="text"
                  name="businessPhone"
                  defaultValue={siteSettings.business_phone || ''}
                  placeholder="e.g., +91 88796 55807"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Instagram link</label>
                <input
                  type="url"
                  name="socialInstagram"
                  defaultValue={siteSettings.social_instagram || ''}
                  placeholder="https://instagram.com/..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Facebook link</label>
                <input
                  type="url"
                  name="socialFacebook"
                  defaultValue={siteSettings.social_facebook || ''}
                  placeholder="https://facebook.com/..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>YouTube link</label>
                <input
                  type="url"
                  name="socialYoutube"
                  defaultValue={siteSettings.social_youtube || ''}
                  placeholder="https://youtube.com/@..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* Tab: Tax & Invoices */}
          <div className={activeTab === 'tax' ? 'space-y-5' : 'hidden'}>
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Tax & invoice info</h2>
              <p className="text-xs text-[#68625B] mt-0.5">
                Printed on customer and local delivery GST tax invoices using the shop address above.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Business / trade name</label>
                <input
                  type="text"
                  name="tradeName"
                  defaultValue={siteSettings.trade_name || 'BEAUTY LOOKS'}
                  placeholder="BEAUTY LOOKS"
                  maxLength={120}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>GST number (GSTIN, 15 characters)</label>
                <input
                  type="text"
                  name="gstin"
                  defaultValue={siteSettings.gstin || ''}
                  placeholder="27AFXPT1740C1Z6"
                  maxLength={15}
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Seller state</label>
                <input
                  type="text"
                  name="sellerState"
                  defaultValue={siteSettings.seller_state || 'Maharashtra'}
                  placeholder="Maharashtra"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>State code (2 digits)</label>
                <input
                  type="text"
                  name="sellerStateCode"
                  defaultValue={siteSettings.seller_state_code || '27'}
                  placeholder="27"
                  pattern="[0-9]{2}"
                  maxLength={2}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Default HSN code</label>
                <input
                  type="text"
                  name="defaultHsnCode"
                  defaultValue={siteSettings.default_hsn_code || '3304'}
                  placeholder="3304"
                  maxLength={8}
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
                <span className="text-xs text-[#68625B] mt-1">
                  Used unless a product has its own HSN code.
                </span>
              </div>

              <div className="flex flex-col">
                <label className={LABEL_CLASS}>Default GST rate (%)</label>
                <input
                  type="number"
                  name="defaultGstRate"
                  defaultValue={siteSettings.default_gst_rate ?? 18}
                  min={0}
                  max={28}
                  step="0.01"
                  placeholder="18"
                  className={INPUT_CLASS}
                />
                <span className="text-xs text-[#68625B] mt-1">
                  Product prices include GST. You can override this per product.
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-[#E8E2DA]">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {loading ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </AdminCard>
      </form>

      {/* Tab: Local Delivery (has its own save action) */}
      {activeTab === 'delivery' && (
        <AdminCard padding="lg" className="max-w-3xl">
          <h2 className="text-base font-semibold text-[#1C1917] mb-1">
            Local Mumbai delivery areas
          </h2>
          <div className="mt-2">
            <SelfDeliveryPincodeManager
              inline
              pincodes={selfFulfilPincodes}
              eta={selfFulfilEta}
              onUpdated={onSelfFulfilUpdated}
            />
          </div>
        </AdminCard>
      )}
    </div>
  );
}
