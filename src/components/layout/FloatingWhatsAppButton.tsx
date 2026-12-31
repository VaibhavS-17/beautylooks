'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
import { useWhatsAppSupportNumber } from './WhatsAppSupportProvider';
import { buildWaMeUrl } from '@/lib/whatsapp/phone';

export default function FloatingWhatsAppButton() {
  const pathname = usePathname();
  const isCheckout = pathname?.startsWith('/checkout');
  const supportNumber = useWhatsAppSupportNumber();
  const href = buildWaMeUrl(
    supportNumber,
    'Hi Beauty Looks Mumbai! I have a question about your products.'
  );

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      title="Chat on WhatsApp"
      className={`fixed bottom-24 right-4 md:bottom-6 md:right-8 z-40 w-12 h-12 rounded-full bg-[#25D366] text-white shadow-[0_8px_24px_rgba(37,211,102,0.4)] ${isCheckout ? 'hidden md:flex' : 'flex'} items-center justify-center hover:scale-105 hover:bg-[#1fb858] active:scale-95 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2`}
    >
      <MessageCircle size={24} strokeWidth={2} />
    </a>
  );
}
