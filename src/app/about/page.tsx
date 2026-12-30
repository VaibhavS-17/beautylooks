import ClientPage from './ClientPage';
import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'About Us',
  description:
    'Discover the story behind Beauty Looks Mumbai — delivering 100% authentic salon-grade skincare, facial kits, and cosmetics across Mumbai and India.',
  path: '/about',
});

export default function Page() {
  return <ClientPage />;
}
