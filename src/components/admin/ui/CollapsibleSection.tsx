'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  description?: string;
  badge?: string;
  defaultOpen?: boolean;
  keepMounted?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function CollapsibleSection({
  title,
  description,
  badge,
  defaultOpen = false,
  keepMounted = false,
  children,
  className = '',
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={`border border-[#E8E2DA] rounded-xl bg-white overflow-hidden ${className}`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F7] transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-[#1C1917]">{title}</span>
            {badge && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[#F5F3EF] text-[#68625B]">
                {badge}
              </span>
            )}
          </div>
          {description && (
            <p className="text-xs text-[#68625B] mt-0.5">{description}</p>
          )}
        </div>
        <ChevronDown
          size={16}
          className={`text-[#68625B] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {(open || keepMounted) && (
        <div
          className={`px-4 pb-4 pt-3 border-t border-[#E8E2DA] bg-[#FAF9F7]/50 space-y-4 ${
            open ? '' : 'hidden'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
