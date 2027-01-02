'use client';

import React, { useState } from 'react';
import { Plus, Trash2, HelpCircle, Save, Loader2 } from 'lucide-react';
import { updateSiteSettings } from '@/app/actions/adminActions';
import { AdminCard, AdminEmptyState, AdminPageHeader } from '@/components/admin/ui';

interface FaqsTabProps {
  siteSettings: {
    hero_title: string;
    hero_subtitle: string;
    hero_description: string;
    hero_image_url: string;
    hero_mobile_image_url?: string;
    hero_button_text: string;
    hero_button_link: string;
    common_faqs?: Array<{ question: string; answer: string }>;
  };
  triggerToast: (message: string, isError?: boolean) => void;
}

const INPUT_CLASS =
  'w-full text-sm py-2 px-3 bg-white border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] text-[#1C1917] placeholder:text-[#9C948A]';

export default function FaqsTab({ siteSettings, triggerToast }: FaqsTabProps) {
  const [faqsList, setFaqsList] = useState<Array<{ question: string; answer: string }>>(
    siteSettings.common_faqs || []
  );
  const [saving, setSaving] = useState(false);

  const handleSaveFaqs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData();
    formData.append('heroTitle', siteSettings.hero_title || 'Beauty Looks Mumbai');
    formData.append('heroSubtitle', siteSettings.hero_subtitle || 'GENUINE • SIMPLE • AFFORDABLE');
    formData.append('heroDescription', siteSettings.hero_description || 'Curated luxury skincare and cosmetics.');
    formData.append('heroImageUrl', siteSettings.hero_image_url || '');
    formData.append('heroMobileImageUrl', siteSettings.hero_mobile_image_url || '');
    formData.append('heroButtonText', siteSettings.hero_button_text || 'SHOP NOW');
    formData.append('heroButtonLink', siteSettings.hero_button_link || '/products');
    formData.append(
      'commonFaqs',
      JSON.stringify(faqsList.filter((f) => f.question.trim() && f.answer.trim()))
    );

    const res = await updateSiteSettings(formData);
    setSaving(false);

    if (res.error) {
      triggerToast(res.error, true);
    } else {
      triggerToast('Common FAQs saved.');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in max-w-3xl">
      <AdminPageHeader
        title="Common FAQs"
        description="These questions appear automatically on every product page unless a product has its own."
        actions={
          <button
            type="button"
            onClick={() => setFaqsList([...faqsList, { question: '', answer: '' }])}
            className="px-4 py-2 bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus size={16} />
            Add question
          </button>
        }
      />

      <AdminCard padding="lg">
        <form onSubmit={handleSaveFaqs} className="space-y-4">
          {faqsList.length === 0 ? (
            <AdminEmptyState
              icon={<HelpCircle size={20} />}
              title="No common FAQs yet"
              description="Add answers to frequent questions like shipping time, skin suitability, and returns."
              action={
                <button
                  type="button"
                  onClick={() => setFaqsList([{ question: '', answer: '' }])}
                  className="px-4 py-2 bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={15} />
                  Add first question
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {faqsList.map((faq, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-[#FAF9F7] border border-[#E8E2DA] rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#68625B]">
                      Question {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFaqsList(faqsList.filter((_, i) => i !== idx))}
                      className="text-xs font-medium text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      Remove
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">
                      Question
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Is this suitable for sensitive skin?"
                      value={faq.question}
                      onChange={(e) => {
                        const updated = [...faqsList];
                        updated[idx] = { ...updated[idx], question: e.target.value };
                        setFaqsList(updated);
                      }}
                      required
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">
                      Answer
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Write a short, helpful answer…"
                      value={faq.answer}
                      onChange={(e) => {
                        const updated = [...faqsList];
                        updated[idx] = { ...updated[idx], answer: e.target.value };
                        setFaqsList(updated);
                      }}
                      required
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {faqsList.length > 0 && (
            <div className="pt-4 flex justify-end border-t border-[#E8E2DA]">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-[#8F6E47] hover:bg-[#785B38] text-white rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                {saving ? 'Saving…' : 'Save FAQs'}
              </button>
            </div>
          )}
        </form>
      </AdminCard>
    </div>
  );
}
