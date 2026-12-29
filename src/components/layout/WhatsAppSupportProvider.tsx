'use client';

import React, { createContext, useContext } from 'react';
import { DEFAULT_SUPPORT_NUMBER } from '@/lib/whatsapp/phone';

const WhatsAppSupportContext = createContext<string>(DEFAULT_SUPPORT_NUMBER);

export function WhatsAppSupportProvider({
  supportNumber,
  children,
}: {
  supportNumber: string;
  children: React.ReactNode;
}) {
  return (
    <WhatsAppSupportContext.Provider value={supportNumber || DEFAULT_SUPPORT_NUMBER}>
      {children}
    </WhatsAppSupportContext.Provider>
  );
}

export function useWhatsAppSupportNumber(): string {
  return useContext(WhatsAppSupportContext);
}
