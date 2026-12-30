import { safeJsonLd } from '@/lib/seo';

interface JsonLdProps {
  data: Record<string, unknown> | null | undefined;
}

export function JsonLd({ data }: JsonLdProps) {
  if (!data) return null;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(data) }}
    />
  );
}
