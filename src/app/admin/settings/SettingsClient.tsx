'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import SettingsTab from '../tabs/SettingsTab';
import { updateSiteSettings } from '@/app/actions/adminActions';

interface SiteSettings {
  hero_title: string;
  hero_subtitle: string;
  hero_description: string;
  hero_image_url: string;
  hero_mobile_image_url?: string;
  hero_video_url?: string;
  hero_button_text: string;
  hero_button_link: string;
  common_faqs?: Array<{ question: string; answer: string }>;
  social_instagram?: string;
  social_facebook?: string;
  social_youtube?: string;
  business_address?: string;
  business_phone?: string;
  trade_name?: string;
  gstin?: string;
  seller_state?: string;
  seller_state_code?: string;
  default_hsn_code?: string;
  default_gst_rate?: number;
}

export default function SettingsClient({
  initialSettings,
  initialSelfFulfilPincodes = [],
  initialSelfFulfilEta = '1-2 business days',
}: {
  initialSettings: SiteSettings;
  initialSelfFulfilPincodes?: string[];
  initialSelfFulfilEta?: string;
}) {
  const router = useRouter();
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(initialSettings);
  const [selfFulfilPincodes, setSelfFulfilPincodes] = useState<string[]>(initialSelfFulfilPincodes);
  const [selfFulfilEta, setSelfFulfilEta] = useState<string>(initialSelfFulfilEta);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setSiteSettings(initialSettings);
  }, [initialSettings]);

  const handleSettingsSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await updateSiteSettings(formData);
      if (res && res.error) {
        toast.error(res.error);
      } else {
        toast.success('Store settings saved.');
        router.refresh();
      }
    } catch {
      toast.error('Could not save settings right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SettingsTab
      siteSettings={siteSettings}
      handleSettingsSubmit={handleSettingsSubmit}
      loading={loading}
      selfFulfilPincodes={selfFulfilPincodes}
      selfFulfilEta={selfFulfilEta}
      onSelfFulfilUpdated={(nextPincodes, nextEta) => {
        setSelfFulfilPincodes(nextPincodes);
        setSelfFulfilEta(nextEta);
      }}
    />
  );
}
