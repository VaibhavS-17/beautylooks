'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

export interface NavLinkProps {
  name: string;
  href: string;
}

export default function NavLinks({ links, isTransparent }: { links: NavLinkProps[], isTransparent?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <div className="hidden md:flex absolute left-1/2 transform -translate-x-1/2 items-center justify-center gap-6 lg:gap-10">
      {links.map((link) => {
        const [linkPath, linkQuery] = link.href.split('?');
        const isActive =
          (linkQuery
            ? pathname === linkPath &&
              searchParams.get('category') === new URLSearchParams(linkQuery).get('category')
            : linkPath === '/products'
              ? pathname === '/products' && !searchParams.get('category')
              : pathname === linkPath || pathname.startsWith(`${linkPath}/`));
        
        return (
          <Link
            key={link.name}
            href={link.href}
            className={`relative text-[11px] tracking-[0.15em] uppercase font-semibold transition-[color,transform] duration-200 ease-out group px-2 py-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-accent)] rounded-sm ${
              isActive 
                ? (isTransparent ? 'text-white' : 'text-[var(--color-accent)]') 
                : `${isTransparent ? 'text-white/80 hover:text-white' : 'text-[var(--color-text-main)] hover:text-[var(--color-accent)]'} hover:-translate-y-0.5`
            }`}
          >
            {link.name}
            <span className={`absolute -bottom-0.5 left-0 w-full h-px origin-left transition-transform duration-200 ease-out ${isTransparent ? 'bg-white' : 'bg-[var(--color-accent)]'} ${
              isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100'
            }`} />
          </Link>
        );
      })}
    </div>
  );
}
