import React from 'react';

interface AdminCardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function AdminCard({
  children,
  className = '',
  padding = 'none',
}: AdminCardProps) {
  return (
    <div
      className={`bg-white border border-[#E8E2DA] rounded-xl shadow-[0_1px_2px_rgba(28,25,23,0.03)] ${PADDING_MAP[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
