'use client';

import React, { useState } from 'react';
import { Globe } from 'lucide-react';

interface SeoEditorCardProps {
  initialMetaTitle?: string | null;
  initialMetaDescription?: string | null;
  fallbackTitle: string;
  fallbackDescription: string;
  urlPath: string;
  children?: React.ReactNode;
}

const DOMAIN_LABEL = 'beautylooksmumbai.com';
const TITLE_RECOMMENDED_MAX = 60;
const DESC_RECOMMENDED_MAX = 155;

export default function SeoEditorCard({
  initialMetaTitle,
  initialMetaDescription,
  fallbackTitle,
  fallbackDescription,
  urlPath,
  children,
}: SeoEditorCardProps) {
  const [metaTitle, setMetaTitle] = useState(initialMetaTitle || '');
  const [metaDescription, setMetaDescription] = useState(initialMetaDescription || '');

  const previewTitle = (metaTitle.trim() || fallbackTitle || 'Page Title').slice(0, 70);
  const fullPreviewTitle = previewTitle.includes('Beauty Looks Mumbai')
    ? previewTitle
    : `${previewTitle} | Beauty Looks Mumbai`;
  const previewDesc =
    metaDescription.trim() ||
    fallbackDescription ||
    'Shop 100% genuine skincare, facial kits, and cosmetics with fast delivery in Mumbai and across India.';

  const normalizedPath = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;
  const titleLen = metaTitle.trim().length;
  const descLen = metaDescription.trim().length;

  return (
    <div className="space-y-4 p-4 bg-[#FBF9F6] border border-[#EFECE6] rounded-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-xs uppercase tracking-wider font-bold text-[#1C1917]">
            Search Engine Optimization (Google Preview)
          </h4>
          <p className="text-[11px] text-[#8A8177] mt-0.5">
            Optional — leave blank to use smart automatic defaults.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
          <Globe size={10} /> Auto Ready
        </span>
      </div>

      {/* Live Google SERP Preview */}
      <div className="bg-white border border-[#EFECE6] rounded-xl p-4 shadow-xs space-y-1">
        <div className="flex items-center gap-2 text-[11px] text-[#5C554D] truncate">
          <span className="w-5 h-5 rounded-full bg-[#1C1917] text-[#C9A94E] text-[9px] font-bold flex items-center justify-center shrink-0">
            BL
          </span>
          <span className="truncate">
            {DOMAIN_LABEL}
            <span className="text-[#8A8177]">
              {normalizedPath.replace(/\//g, ' › ')}
            </span>
          </span>
        </div>
        <p className="text-[15px] sm:text-base font-medium text-[#1A0DAB] leading-snug line-clamp-1">
          {fullPreviewTitle}
        </p>
        <p className="text-xs text-[#4D5156] leading-relaxed line-clamp-2">
          {previewDesc}
        </p>
      </div>

      {/* Inputs */}
      <div className="space-y-3">
        <div className="flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D]">
              Google Meta Title (Optional)
            </label>
            <span
              className={`text-[10px] font-semibold ${
                titleLen === 0
                  ? 'text-[#8A8177]'
                  : titleLen <= TITLE_RECOMMENDED_MAX
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {titleLen}/{TITLE_RECOMMENDED_MAX} chars
            </span>
          </div>
          <input
            type="text"
            name="metaTitle"
            value={metaTitle}
            onChange={(e) => setMetaTitle(e.target.value)}
            maxLength={120}
            placeholder={fallbackTitle || 'e.g. Lotus Gold Facial Kit for Glowing Skin'}
            className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-[#5C554D]">
              Google Meta Description (Optional)
            </label>
            <span
              className={`text-[10px] font-semibold ${
                descLen === 0
                  ? 'text-[#8A8177]'
                  : descLen <= DESC_RECOMMENDED_MAX
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {descLen}/{DESC_RECOMMENDED_MAX} chars
            </span>
          </div>
          <textarea
            name="metaDescription"
            value={metaDescription}
            onChange={(e) => setMetaDescription(e.target.value)}
            maxLength={320}
            rows={2}
            placeholder={
              fallbackDescription ||
              'Short 1–2 sentence summary explaining benefits, skin type, and genuine Mumbai/Pan-India delivery.'
            }
            className="w-full text-sm py-2 px-3 border border-[#EFECE6] rounded-xl focus:border-[#CA8A04] outline-none bg-white"
          />
        </div>

        {children}
      </div>
    </div>
  );
}
