'use client';

import React, { useState } from 'react';

interface SeoEditorCardProps {
  initialMetaTitle?: string | null;
  initialMetaDescription?: string | null;
  fallbackTitle: string;
  fallbackDescription: string;
  urlPath: string;
  embedded?: boolean;
  children?: React.ReactNode;
}

const DOMAIN_LABEL = 'beautylooksmumbai.in';
const TITLE_RECOMMENDED_MAX = 60;
const DESC_RECOMMENDED_MAX = 155;

export default function SeoEditorCard({
  initialMetaTitle,
  initialMetaDescription,
  fallbackTitle,
  fallbackDescription,
  urlPath,
  embedded = false,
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
    'Shop genuine skincare, facial kits, and cosmetics with fast delivery in Mumbai and across India.';

  const normalizedPath = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;
  const titleLen = metaTitle.trim().length;
  const descLen = metaDescription.trim().length;

  const inner = (
    <div className="space-y-4">
      {!embedded && (
        <div>
          <h4 className="text-sm font-medium text-[#1C1917]">
            Google search preview (optional)
          </h4>
          <p className="text-xs text-[#68625B] mt-0.5">
            Leave blank to use automatic text from your page details.
          </p>
        </div>
      )}

      {/* Live Google Search Preview */}
      <div className="bg-white border border-[#E8E2DA] rounded-lg p-3.5 space-y-1">
        <div className="flex items-center gap-2 text-xs text-[#68625B] truncate">
          <span className="w-5 h-5 rounded-full bg-[#1C1917] text-[#F5EFE6] text-[9px] font-semibold flex items-center justify-center shrink-0">
            BL
          </span>
          <span className="truncate">
            {DOMAIN_LABEL}
            <span className="text-[#9C948A]">
              {normalizedPath.replace(/\//g, ' › ')}
            </span>
          </span>
        </div>
        <p className="text-[15px] font-medium text-[#1A0DAB] leading-snug line-clamp-1">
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
            <label className="text-xs font-medium text-[#1C1917]">
              Search title
            </label>
            <span
              className={`text-xs ${
                titleLen === 0
                  ? 'text-[#68625B]'
                  : titleLen <= TITLE_RECOMMENDED_MAX
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {titleLen}/{TITLE_RECOMMENDED_MAX}
            </span>
          </div>
          <input
            type="text"
            name="metaTitle"
            value={metaTitle}
            onChange={(e) => setMetaTitle(e.target.value)}
            maxLength={120}
            placeholder={fallbackTitle || 'e.g., Lotus Gold Facial Kit for Glowing Skin'}
            className="w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-[#1C1917]">
              Search description
            </label>
            <span
              className={`text-xs ${
                descLen === 0
                  ? 'text-[#68625B]'
                  : descLen <= DESC_RECOMMENDED_MAX
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {descLen}/{DESC_RECOMMENDED_MAX}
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
              'Short 1–2 sentence summary of benefits and delivery.'
            }
            className="w-full text-sm py-2 px-3 border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]"
          />
        </div>

        {children}
      </div>
    </div>
  );

  if (embedded) return inner;

  return (
    <div className="p-4 bg-[#FAF9F7] border border-[#E8E2DA] rounded-xl">
      {inner}
    </div>
  );
}
