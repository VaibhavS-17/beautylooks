import ClientPage from './ClientPage';
import { Metadata } from 'next';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Create Account',
  description: 'Create a new Beauty Looks Mumbai account.',
  ...NO_INDEX_METADATA,
};

export default function Page() {
  return <ClientPage />;
}
