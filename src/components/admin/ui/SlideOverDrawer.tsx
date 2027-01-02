'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SlideOverDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}

const SIZE_MAP = {
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-xl',
  xl: 'sm:max-w-2xl',
};

export function SlideOverDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  headerActions,
  footer,
  size = 'lg',
  children,
}: SlideOverDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#1C1917]/35 backdrop-blur-[1px] animate-fade-in"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full ${SIZE_MAP[size]} bg-[#FAF9F7] h-[100dvh] flex flex-col shadow-2xl border-l border-[#E8E2DA] animate-fade-in`}
      >
        <div className="shrink-0 bg-white border-b border-[#E8E2DA] px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-semibold text-[#1C1917] font-sans leading-snug truncate">
              {title}
            </h2>
            {subtitle && (
              <div className="mt-1 text-xs text-[#68625B] flex flex-wrap items-center gap-x-2 gap-y-1">
                {subtitle}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#68625B] hover:text-[#1C1917] hover:bg-[#F5F3EF] transition-colors cursor-pointer"
              aria-label="Close panel"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 bg-white border-t border-[#E8E2DA] px-5 py-3.5 flex items-center justify-end gap-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
