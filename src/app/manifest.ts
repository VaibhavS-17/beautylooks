import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/lib/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: 'Beauty Looks',
    description:
      'Simple • Genuine • Affordable. Shop 100% authentic salon-grade facial kits, serums, face masks, and cosmetics online in India with fast delivery from Mumbai.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0C0A09',
    theme_color: '#0C0A09',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
