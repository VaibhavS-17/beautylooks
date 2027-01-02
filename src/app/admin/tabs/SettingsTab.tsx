'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import MediaUploader from '@/components/admin/MediaUploader';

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
}

export default function SettingsTab({
  siteSettings,
  handleSettingsSubmit,
  loading
}: SettingsTabProps) {
  const [uploadedHeroImg, setUploadedHeroImg] = useState(siteSettings.hero_image_url);
  const [uploadedHeroMobileImg, setUploadedHeroMobileImg] = useState(siteSettings.hero_mobile_image_url || '');
  const [uploadedHeroVideo, setUploadedHeroVideo] = useState(siteSettings.hero_video_url || '');


  return (
    <div className="space-y-6 animate-fade-in text-left">
      <div>
        <h2 className="text-2xl font-bold font-display">Store Showcase Editor</h2>
        <p className="text-sm text-[#8A8177]">Edit homepage banners and call-to-actions.</p>
      </div>

      <form onSubmit={handleSettingsSubmit} className="bg-white border border-[#EFECE6] p-6 sm:p-8 rounded-2xl shadow-sm space-y-6 max-w-3xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col col-span-2">
            <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Hero Title</label>
            <input 
              type="text" 
              name="heroTitle" 
              defaultValue={siteSettings.hero_title} 
              required 
              className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" 
            />
          </div>

          <div className="flex flex-col col-span-2">
            <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Hero Subtitle</label>
            <input 
              type="text" 
              name="heroSubtitle" 
              defaultValue={siteSettings.hero_subtitle} 
              required 
              className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" 
            />
          </div>

          <div className="flex flex-col col-span-2">
            <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Hero Tagline / Description</label>
            <textarea 
              name="heroDescription" 
              defaultValue={siteSettings.hero_description} 
              required 
              rows={3} 
              className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" 
            />
          </div>

          <div className="flex flex-col">
            <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Button Call-To-Action Text</label>
            <input 
              type="text" 
              name="heroButtonText" 
              defaultValue={siteSettings.hero_button_text} 
              required 
              className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" 
            />
          </div>

          <div className="flex flex-col">
            <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">Button Target Link</label>
            <input 
              type="text" 
              name="heroButtonLink" 
              defaultValue={siteSettings.hero_button_link} 
              required 
              className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none" 
            />
          </div>

          <div className="col-span-2 md:col-span-1">
            <MediaUploader
              label="Hero Background Banner Image (Desktop)"
              helpText="Recommended: 1920x1080 (16:9 ratio), max 5MB"
              folder="hero"
              currentValue={uploadedHeroImg}
              onChange={setUploadedHeroImg}
              acceptTypes="image/*"
              maxSizeMB={5}
              required
            />
            <input type="hidden" name="heroImageUrl" value={uploadedHeroImg} />
          </div>

          <div className="col-span-2 md:col-span-1">
            <MediaUploader
              label="Hero Background Banner Image (Mobile)"
              helpText="Recommended: 1080x1920 (9:16 portrait ratio), max 5MB"
              folder="hero"
              currentValue={uploadedHeroMobileImg}
              onChange={setUploadedHeroMobileImg}
              acceptTypes="image/*"
              maxSizeMB={5}
            />
            <input type="hidden" name="heroMobileImageUrl" value={uploadedHeroMobileImg} />
          </div>

          <div className="col-span-2">
            <MediaUploader
              label="Hero Background Video (Desktop)"
              helpText="Optional (overrides desktop image). Recommended: 1920x1080 (16:9 ratio), MP4/WebM, max 50MB"
              folder="hero"
              currentValue={uploadedHeroVideo}
              onChange={setUploadedHeroVideo}
              acceptTypes="video/*"
              maxSizeMB={50}
            />
            <input type="hidden" name="heroVideoUrl" value={uploadedHeroVideo} />
          </div>
        </div>

        {/* SEO Business & Social Profiles (Powers Google OnlineStore Schema) */}
        <div className="pt-6 border-t border-[#EFECE6] space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#1C1917] uppercase tracking-wider">
              Store Contact &amp; Social Profiles (SEO)
            </h3>
            <p className="text-xs text-[#8A8177] mt-0.5">
              Optional — helps Google verify your brand, maps location, and official social pages.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col md:col-span-2">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Business Street Address (Mumbai 400080)
              </label>
              <input
                type="text"
                name="businessAddress"
                defaultValue={siteSettings.business_address || ''}
                placeholder="e.g. Shop 12, Mulund West, Mumbai"
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Public Business Phone
              </label>
              <input
                type="text"
                name="businessPhone"
                defaultValue={siteSettings.business_phone || ''}
                placeholder="e.g. +91 88796 55807"
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Instagram URL
              </label>
              <input
                type="url"
                name="socialInstagram"
                defaultValue={siteSettings.social_instagram || ''}
                placeholder="https://instagram.com/..."
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Facebook URL
              </label>
              <input
                type="url"
                name="socialFacebook"
                defaultValue={siteSettings.social_facebook || ''}
                placeholder="https://facebook.com/..."
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                YouTube URL
              </label>
              <input
                type="url"
                name="socialYoutube"
                defaultValue={siteSettings.social_youtube || ''}
                placeholder="https://youtube.com/@..."
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>
          </div>
        </div>

        {/* Business & GST Invoice Details (Trade Name Only — No Bank Details) */}
        <div className="pt-6 border-t border-[#EFECE6] space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#1C1917] uppercase tracking-wider">
              Business &amp; GST Invoice Details
            </h3>
            <p className="text-xs text-[#8A8177] mt-0.5">
              Printed on customer and local delivery GST Tax Invoices (uses the Business Street Address above). Trade Name only — bank details are intentionally omitted.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Trade Name
              </label>
              <input
                type="text"
                name="tradeName"
                defaultValue={siteSettings.trade_name || 'BEAUTY LOOKS'}
                placeholder="BEAUTY LOOKS"
                maxLength={120}
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                GSTIN (15 characters)
              </label>
              <input
                type="text"
                name="gstin"
                defaultValue={siteSettings.gstin || ''}
                placeholder="27AFXPT1740C1Z6"
                maxLength={15}
                className="w-full text-sm font-mono uppercase py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Seller State
              </label>
              <input
                type="text"
                name="sellerState"
                defaultValue={siteSettings.seller_state || 'Maharashtra'}
                placeholder="Maharashtra"
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Seller State Code (2 digits)
              </label>
              <input
                type="text"
                name="sellerStateCode"
                defaultValue={siteSettings.seller_state_code || '27'}
                placeholder="27"
                pattern="[0-9]{2}"
                maxLength={2}
                className="w-full text-sm font-mono py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Default HSN Code
              </label>
              <input
                type="text"
                name="defaultHsnCode"
                defaultValue={siteSettings.default_hsn_code || '3304'}
                placeholder="3304"
                maxLength={8}
                className="w-full text-sm font-mono uppercase py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
              <span className="text-[11px] text-[#8A8177] mt-1">
                Used when a product does not specify its own HSN code.
              </span>
            </div>

            <div className="flex flex-col">
              <label className="text-xs uppercase tracking-wider font-semibold text-[#5C554D] mb-1">
                Default GST Rate (%)
              </label>
              <input
                type="number"
                name="defaultGstRate"
                defaultValue={siteSettings.default_gst_rate ?? 18}
                min={0}
                max={28}
                step="0.01"
                placeholder="18"
                className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none"
              />
              <span className="text-[11px] text-[#8A8177] mt-1">
                Prices are treated as GST-inclusive. Overridable per product.
              </span>
            </div>
          </div>
        </div>



        <div className="flex justify-end pt-4 border-t border-[#EFECE6]">
          <button
            type="submit"
            disabled={loading}
            className="bg-[#CA8A04] hover:bg-[#1C1917] text-white text-xs px-6 py-3 font-semibold uppercase tracking-wider rounded-xl transition-all shadow-sm flex items-center space-x-1.5"
          >
            {loading && <Loader2 size={12} className="animate-spin" />}
            <span>{loading ? 'Saving Settings...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
