import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { BreadcrumbEntry } from '@/lib/seo';

interface BreadcrumbsProps {
  items: BreadcrumbEntry[];
  className?: string;
}

export function Breadcrumbs({ items, className = '' }: BreadcrumbsProps) {
  if (!items.length) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className={`flex items-center flex-wrap gap-y-1 text-[11px] font-semibold tracking-wider uppercase text-text-muted ${className}`}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={item.path} className="inline-flex items-center min-w-0">
            {idx > 0 && (
              <ChevronRight
                size={12}
                aria-hidden="true"
                className="mx-2 text-border shrink-0"
              />
            )}
            {isLast ? (
              <span
                aria-current="page"
                className="text-text-main font-bold truncate max-w-[220px] sm:max-w-md"
              >
                {item.name}
              </span>
            ) : (
              <Link
                href={item.path}
                className="hover:text-accent transition-colors whitespace-nowrap"
              >
                {item.name}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
