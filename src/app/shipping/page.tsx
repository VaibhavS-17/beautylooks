import ClientPage from './ClientPage';
import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Shipping & Delivery Policy',
  description:
    'Fast shipping across Mumbai (2–4 days, express on select pincodes) and Pan-India delivery (4–6 days). Free standard shipping on orders over ₹499.',
  path: '/shipping',
});

export default function Page() {
  return <ClientPage />;
}
