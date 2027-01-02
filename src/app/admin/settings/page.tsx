import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { getShippingSettings } from '@/lib/shipping/config';
import SettingsClient from './SettingsClient';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const supabase = await createClient();

  const [{ data: siteSettingsData, error }, shippingSettings] = await Promise.all([
    supabase.from('site_settings').select('*').eq('id', 'default').single(),
    getShippingSettings(),
  ]);

  if (error) {
    console.error('Error fetching site settings:', error);
  }

  const mappedSettings = siteSettingsData
    ? {
        hero_title: siteSettingsData.hero_title || 'Beauty Looks Mumbai',
        hero_subtitle: siteSettingsData.hero_subtitle || 'GENUINE • SIMPLE • AFFORDABLE',
        hero_description: siteSettingsData.hero_description || 'Curated luxury skincare and cosmetics.',
        hero_image_url: siteSettingsData.hero_image_url || '',
        hero_mobile_image_url: siteSettingsData.hero_mobile_image_url || '',
        hero_video_url: siteSettingsData.hero_video_url || '',
        hero_button_text: siteSettingsData.hero_button_text || 'SHOP NOW',
        hero_button_link: siteSettingsData.hero_button_link || '/products',
        common_faqs: siteSettingsData.common_faqs || [],
        social_instagram: siteSettingsData.social_instagram || '',
        social_facebook: siteSettingsData.social_facebook || '',
        social_youtube: siteSettingsData.social_youtube || '',
        business_address: siteSettingsData.business_address || '',
        business_phone: siteSettingsData.business_phone || '',
        trade_name: siteSettingsData.trade_name || 'BEAUTY LOOKS',
        gstin: siteSettingsData.gstin || '',
        seller_state: siteSettingsData.seller_state || 'Maharashtra',
        seller_state_code: siteSettingsData.seller_state_code || '27',
        default_hsn_code: siteSettingsData.default_hsn_code || '3304',
        default_gst_rate:
          siteSettingsData.default_gst_rate !== null && siteSettingsData.default_gst_rate !== undefined
            ? Number(siteSettingsData.default_gst_rate)
            : 18,
      }
    : {
        hero_title: 'Beauty Looks Mumbai',
        hero_subtitle: 'GENUINE • SIMPLE • AFFORDABLE',
        hero_description: 'Curated luxury skincare and cosmetics.',
        hero_image_url: '',
        hero_mobile_image_url: '',
        hero_video_url: '',
        hero_button_text: 'SHOP NOW',
        hero_button_link: '/products',
        common_faqs: [],
        social_instagram: '',
        social_facebook: '',
        social_youtube: '',
        business_address: '',
        business_phone: '',
        trade_name: 'BEAUTY LOOKS',
        gstin: '27AFXPT1740C1Z6',
        seller_state: 'Maharashtra',
        seller_state_code: '27',
        default_hsn_code: '3304',
        default_gst_rate: 18,
      };

  return (
    <SettingsClient
      initialSettings={mappedSettings}
      initialSelfFulfilPincodes={shippingSettings.self_fulfil_pincodes}
      initialSelfFulfilEta={shippingSettings.self_fulfil_eta}
    />
  );
}
