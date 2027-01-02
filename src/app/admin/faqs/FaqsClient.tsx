'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import FaqsTab from '../tabs/FaqsTab';

interface SiteSettings {
  hero_title: string;
  hero_subtitle: string;
  hero_description: string;
  hero_image_url: string;
  hero_mobile_image_url?: string;
  hero_button_text: string;
  hero_button_link: string;
  common_faqs?: Array<{ question: string; answer: string }>;
}

export default function FaqsClient({ initialSettings }: { initialSettings: SiteSettings }) {
  const router = useRouter();
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);

  React.useEffect(() => {
    setSettings(initialSettings);
  }, [initialSettings]);

  const triggerToast = (message: string, isError = false) => {
    if (isError) toast.error(message);
    else toast.success(message);
    router.refresh();
  };

  return <FaqsTab siteSettings={settings} triggerToast={triggerToast} />;
}
