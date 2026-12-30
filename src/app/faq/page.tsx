import ClientPage from './ClientPage';
import { Metadata } from 'next';
import { JsonLd } from '@/components/shared/JsonLd';
import { FAQ_ITEMS } from '@/lib/faq-data';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
} from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Frequently Asked Questions (FAQ)',
  description:
    'Answers to common questions about Beauty Looks Mumbai orders, Mumbai & Pan-India shipping, 7-day returns, and genuine skincare formulations.',
  path: '/faq',
});

export default function Page() {
  return (
    <>
      <JsonLd data={buildFaqJsonLd(FAQ_ITEMS)} />
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'FAQ', path: '/faq' },
        ])}
      />
      <ClientPage />
    </>
  );
}
