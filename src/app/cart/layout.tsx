import type { Metadata } from 'next';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Shopping Bag',
  description: 'Review the items in your shopping bag.',
  ...NO_INDEX_METADATA,
};

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
