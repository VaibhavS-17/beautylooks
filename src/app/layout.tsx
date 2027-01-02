import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import RootLayoutClient from "@/components/layout/RootLayoutClient";
import { createPublicClient } from '@/lib/supabase/public';
import { getPublicWhatsAppSupportNumber } from '@/lib/whatsapp/config';
import { JsonLd } from '@/components/shared/JsonLd';
import { GoogleAnalytics } from '@/components/shared/GoogleAnalytics';
import { Analytics } from '@vercel/analytics/next';
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_WIDTH,
  DEFAULT_OG_IMAGE_HEIGHT,
  absoluteUrl,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
} from '@/lib/seo';

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0C0A09' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

const googleVerification = process.env.NEXT_PUBLIC_GSC_VERIFICATION;
const bingVerification = process.env.NEXT_PUBLIC_BING_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | Genuine Skincare, Facial Kits & Cosmetics Online in India`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'Simple • Genuine • Affordable. Shop 100% authentic salon-grade facial kits, serums, face masks, and cosmetics online in India with fast delivery from Mumbai.',
  keywords: [
    'beauty looks mumbai',
    'beautylooks mumbai',
    'beauty looks',
    'skincare online india',
    'facial kits mumbai',
    'genuine cosmetics india',
    'serums',
    'face masks',
    'salon skincare at home',
    'cleansers',
  ],
  applicationName: SITE_NAME,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} | Genuine Skincare, Facial Kits & Cosmetics`,
    description:
      'Shop 100% authentic salon-grade facial kits, serums, face masks, and cosmetics with fast delivery across Mumbai & India.',
    images: [
      {
        url: absoluteUrl(DEFAULT_OG_IMAGE),
        width: DEFAULT_OG_IMAGE_WIDTH,
        height: DEFAULT_OG_IMAGE_HEIGHT,
        alt: `${SITE_NAME} — Genuine Skincare & Cosmetics`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} | Genuine Skincare, Facial Kits & Cosmetics`,
    description:
      'Shop 100% authentic salon-grade facial kits, serums, face masks, and cosmetics with fast delivery across Mumbai & India.',
    images: [absoluteUrl(DEFAULT_OG_IMAGE)],
  },
  ...((googleVerification || bingVerification)
    ? {
        verification: {
          ...(googleVerification ? { google: googleVerification } : {}),
          ...(bingVerification
            ? { other: { 'msvalidate.01': bingVerification } }
            : {}),
        },
      }
    : {}),
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let categories: any[] = [];
  let whatsappSupportNumber = '918879655807';
  let storeOrgMeta: {
    social_instagram?: string | null;
    social_facebook?: string | null;
    social_youtube?: string | null;
    business_address?: string | null;
    business_phone?: string | null;
  } | null = null;
  try {
    const supabase = createPublicClient();
    const [{ data }, supportNum, { data: settingsData }] = await Promise.all([
      supabase
        .from('categories')
        .select('id, name, slug')
        .order('created_at', { ascending: true }),
      getPublicWhatsAppSupportNumber(),
      supabase
        .from('site_settings')
        .select('social_instagram, social_facebook, social_youtube, business_address, business_phone')
        .eq('id', 'default')
        .single(),
    ]);
    categories = data || [];
    whatsappSupportNumber = supportNum;
    storeOrgMeta = settingsData;
  } catch {
    categories = [];
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${playfair.variable} h-full antialiased`}>
      <head>
        {supabaseUrl && (
          <>
            <link rel="preconnect" href={supabaseUrl} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={supabaseUrl} />
          </>
        )}
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col font-sans">
        <GoogleAnalytics />
        <JsonLd
          data={buildOrganizationJsonLd({
            supportPhone: storeOrgMeta?.business_phone || whatsappSupportNumber,
            streetAddress: storeOrgMeta?.business_address,
            socialLinks: [
              storeOrgMeta?.social_instagram,
              storeOrgMeta?.social_facebook,
              storeOrgMeta?.social_youtube,
            ],
          })}
        />
        <JsonLd data={buildWebSiteJsonLd()} />
        <RootLayoutClient categories={categories || []} whatsappSupportNumber={whatsappSupportNumber}>{children}</RootLayoutClient>
        <Analytics />
      </body>
    </html>
  );
}
