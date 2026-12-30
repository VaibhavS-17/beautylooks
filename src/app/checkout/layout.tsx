import type { Metadata } from 'next';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your Beauty Looks Mumbai order securely.',
  ...NO_INDEX_METADATA,
};

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
