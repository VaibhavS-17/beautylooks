import React from 'react';

interface AdminEmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function AdminEmptyState({
  icon,
  title,
  description,
  action,
}: AdminEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-11 h-11 rounded-full bg-[#F5F3EF] border border-[#E8E2DA] flex items-center justify-center text-[#68625B] mb-3">
        {icon}
      </div>
      <p className="text-sm font-medium text-[#1C1917]">{title}</p>
      {description && (
        <p className="mt-1 text-xs text-[#68625B] max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
