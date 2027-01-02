import ClientPage from './ClientPage';
import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Shipping & Delivery Policy',
  description:
    'Estimated delivery in 1–4 days across Mumbai, Navi Mumbai & Thane (subject to availability) and 6–10 days Pan-India. Free standard shipping on orders over ₹499.',
  path: '/shipping',
});

export default function Page() {
  return <ClientPage />;
}
