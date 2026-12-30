import ClientPage from './ClientPage';
import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Contact Us',
  description:
    'Get in touch with Beauty Looks Mumbai for skincare recommendations, order tracking, and support across Mumbai and India.',
  path: '/contact',
});

export default function Page() {
  return <ClientPage />;
}
