'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { FAQ_ITEMS, FAQ_CATEGORIES } from '@/lib/faq-data';

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = FAQ_CATEGORIES;

  const filteredFaqs = selectedCategory === 'All'
    ? FAQ_ITEMS
    : FAQ_ITEMS.filter((item) => item.category === selectedCategory);

  return (
    <div className="min-h-screen bg-brand-light py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <span className="text-xs font-bold uppercase tracking-[0.25em] text-accent block mb-3">
            Customer Support
          </span>
          <h1 className="text-3xl sm:text-4xl font-serif text-text-main font-bold tracking-tight">
            Frequently Asked Questions
          </h1>
          <p className="text-sm text-text-muted mt-4 max-w-xl mx-auto font-light leading-relaxed">
            Everything you need to know about our formulations, Mumbai shipping timelines, and returns.
          </p>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setSelectedCategory(cat);
                setOpenIndex(null);
              }}
              className={`px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${
                selectedCategory === cat
                  ? 'bg-text-main text-white shadow-md'
                  : 'bg-white border border-border text-text-muted hover:text-text-main hover:border-text-main'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Accordion List */}
        <div className="space-y-4">
          {filteredFaqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <details
                key={idx}
                className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group"
                open={isOpen}
                onToggle={(e) => {
                  if ((e.target as HTMLDetailsElement).open) {
                    setOpenIndex(idx);
                  } else if (openIndex === idx) {
                    setOpenIndex(null);
                  }
                }}
              >
                <summary
                  className="w-full flex items-center justify-between p-6 text-left gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent list-none [&::-webkit-details-marker]:hidden"
                >
                  <span className="text-sm sm:text-base font-semibold text-text-main">
                    {faq.question}
                  </span>
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 group-open:bg-text-main group-open:text-white group-open:rotate-180 bg-secondary text-text-muted"
                  >
                    <ChevronDown size={16} />
                  </div>
                </summary>
                <div className="px-6 pb-6 pt-1 border-t border-border/40 text-sm text-text-muted font-light leading-relaxed">
                  {faq.answer}
                </div>
              </details>
            );
          })}
        </div>

        {/* Still need help CTA */}
        <div className="mt-16 bg-white border border-border rounded-3xl p-8 sm:p-10 text-center">
          <HelpCircle className="w-10 h-10 text-accent mx-auto mb-4" />
          <h3 className="text-lg font-bold text-text-main mb-2">Still Have Questions?</h3>
          <p className="text-sm text-text-muted font-light max-w-md mx-auto mb-6">
            Our beauty specialists are available Monday to Saturday to assist you with personalized recommendations.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/contact"
              className="px-6 py-3 bg-text-main text-white text-xs font-bold uppercase tracking-widest rounded-xl hover:bg-black transition-colors"
            >
              Contact Support
            </Link>
            <Link
              href="/shipping"
              className="px-6 py-3 border border-border text-text-main text-xs font-bold uppercase tracking-widest rounded-xl hover:bg-secondary transition-colors"
            >
              Shipping Policy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
