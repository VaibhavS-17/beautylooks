import React from 'react';
import { getWhatsAppDashboardData } from '@/app/actions/whatsappActions';
import WhatsAppClient from './WhatsAppClient';
import { DEFAULT_WHATSAPP_SETTINGS } from '@/lib/whatsapp/config';
import { DEFAULT_SUPPORT_NUMBER } from '@/lib/whatsapp/phone';

export const dynamic = 'force-dynamic';

export default async function AdminWhatsAppPage() {
  const data = await getWhatsAppDashboardData();

  if ('error' in data) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-sm">
        Failed to load WhatsApp console: {data.error}
      </div>
    );
  }

  return (
    <WhatsAppClient
      initialSettings={data.settings || DEFAULT_WHATSAPP_SETTINGS}
      initialSupportNumber={data.supportNumber || DEFAULT_SUPPORT_NUMBER}
      envStatus={data.envStatus}
      initialLogs={data.logs || []}
      initialAbandonedCarts={data.abandonedCarts || []}
    />
  );
}
