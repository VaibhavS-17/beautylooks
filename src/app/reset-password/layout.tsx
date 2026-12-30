import type { Metadata } from 'next';
import { NO_INDEX_METADATA } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Set a new password for your Beauty Looks Mumbai account.',
  ...NO_INDEX_METADATA,
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
