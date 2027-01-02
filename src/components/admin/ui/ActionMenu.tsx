'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface ActionMenuItem {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  section?: string;
  danger?: boolean;
}

interface ActionMenuProps {
  trigger: React.ReactNode;
  items: ActionMenuItem[];
  align?: 'left' | 'right';
  ariaLabel?: string;
  buttonClassName?: string;
}

export function ActionMenu({
  trigger,
  items,
  align = 'right',
  ariaLabel = 'More actions',
  buttonClassName = 'px-3 py-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 transition-colors cursor-pointer',
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={ariaLabel}
        aria-expanded={open}
        className={buttonClassName}
      >
        {trigger}
      </button>

      {open && (
        <div
          className={`absolute z-40 mt-1.5 w-56 rounded-xl bg-white border border-[#E8E2DA] shadow-lg py-1.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          role="menu"
        >
          {items.map((item, idx) => {
            const showSection =
              Boolean(item.section) &&
              (idx === 0 || items[idx - 1].section !== item.section);

            return (
              <React.Fragment key={`${item.label}-${idx}`}>
                {showSection && (
                  <div
                    className={`px-3 pt-2 pb-1 text-[11px] font-medium text-[#68625B] ${
                      idx > 0 ? 'mt-1 border-t border-[#E8E2DA]' : ''
                    }`}
                  >
                    {item.section}
                  </div>
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                    item.danger
                      ? 'text-rose-700 hover:bg-rose-50'
                      : 'text-[#1C1917] hover:bg-[#F5F3EF]'
                  }`}
                >
                  {item.icon && <span className="text-[#68625B] shrink-0">{item.icon}</span>}
                  <span>{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
