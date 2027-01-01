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
    background_color: '#ffffff',
    theme_color: '#0C0A09',
    icons: [
      {
        src: '/icon.png',
        sizes: '1024x1024',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
