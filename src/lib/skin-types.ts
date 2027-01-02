import type { FaqEntry } from '@/lib/seo';

export type SkinTypeSlug = 'oily' | 'dry' | 'combination' | 'sensitive' | 'all';

export interface SkinTypeInfo {
  slug: SkinTypeSlug;
  name: string;
  shortLabel: string;
  headline: string;
  description: string;
  metaDescription: string;
  tips: string[];
  faqs: FaqEntry[];
}

export const SKIN_TYPES: SkinTypeInfo[] = [
  {
    slug: 'oily',
    name: 'Oily Skin',
    shortLabel: 'Oily',
    headline: 'Skincare & Facial Kits for Oily Skin',
    description:
      'Control excess sebum, tighten visible pores, and enjoy a fresh matte glow without stripping your skin barrier. Curated 100% genuine cleansers, serums, and facial kits ideal for oily skin in humid Indian & Mumbai weather.',
    metaDescription:
      'Shop genuine facial kits, serums, face masks, and cleansers for oily skin online in India. Fast dispatch from Mumbai and free delivery above ₹499.',
    tips: [
      'Use a gentle gel or foaming cleanser twice daily to clear excess oil without over-drying.',
      'Look for niacinamide, salicylic acid, clay, and lightweight gel hydrators.',
      'Never skip moisturizer — dehydrated oily skin produces even more oil.',
      'Choose a purifying at-home facial kit once every 2–3 weeks to keep pores clear.',
    ],
    faqs: [
      {
        question: 'Which facial kit is best for oily skin in humid Mumbai weather?',
        answer:
          'Purifying, clay-based, neem, tea tree, or vitamin C facial kits work best for oily skin because they clear excess sebum and leave a lightweight, non-greasy glow.',
      },
      {
        question: 'How often should people with oily skin use a face mask?',
        answer:
          'Using a gentle clay or purifying face mask 1 to 2 times a week helps absorb excess oil and minimize congestion without irritating the skin barrier.',
      },
    ],
  },
  {
    slug: 'dry',
    name: 'Dry Skin',
    shortLabel: 'Dry',
    headline: 'Hydrating Skincare & Facial Kits for Dry Skin',
    description:
      'Deeply nourish flaky, dull, or tight skin with rich hydrating facial kits, moisture-locking serums, and creamy cleansers. Genuine salon-grade formulations delivered across Mumbai and all of India.',
    metaDescription:
      'Buy hydrating facial kits, serums, masks, and gentle cleansers for dry skin online in India. 100% authentic products with fast Mumbai & Pan-India shipping.',
    tips: [
      'Switch to cream or milk cleansers that wash away dirt without stripping natural oils.',
      'Layer hydrating serums (like hyaluronic acid) onto slightly damp skin for deeper plumpness.',
      'Lock in moisture with a nourishing cream mask or overnight sleeping pack.',
      'Avoid harsh grainy scrubs — pick smooth creamy exfoliators instead.',
    ],
    faqs: [
      {
        question: 'What ingredients should I look for if I have dry skin?',
        answer:
          'Look for hyaluronic acid, glycerin, ceramides, shea butter, honey, aloe vera, and botanical oils that replenish moisture and restore softness.',
      },
      {
        question: 'Are hydrating facial kits safe for dull, flaky skin?',
        answer:
          'Yes! Gold, pearl, milk, and hydrating facial kits gently lift dry dead skin cells and replenish moisture for immediate radiance.',
      },
    ],
  },
  {
    slug: 'combination',
    name: 'Combination Skin',
    shortLabel: 'Combination',
    headline: 'Balanced Skincare & Facial Kits for Combination Skin',
    description:
      'Balance an oily T-zone while comforting dry cheeks with thoughtfully curated skincare. Discover genuine multi-benefit facial kits, gentle cleansers, and balancing serums shipped across India from Mumbai.',
    metaDescription:
      'Shop genuine skincare, facial kits, serums, and cleansers for combination skin online in India. Fast delivery across Mumbai & Pan-India.',
    tips: [
      'Cleanse gently with a pH-balanced face wash that keeps both cheeks and T-zone comfortable.',
      'Multi-mask if needed: purifying clay on the T-zone, hydrating cream mask on dry cheeks.',
      'Use lightweight hydrating serums layered under a breathable gel-cream moisturizer.',
      'Stick to gentle exfoliation 1–2 times per week to maintain an even texture.',
    ],
    faqs: [
      {
        question: 'How do I pick a facial kit for combination skin?',
        answer:
          'Opt for balancing fruit, vitamin C, aloe vera, or gentle brightening facial kits that refresh congested pores while still delivering lightweight hydration.',
      },
      {
        question: 'Can I use the same serum on my whole face?',
        answer:
          'Yes, lightweight hydrators like niacinamide and hyaluronic acid suit both oily T-zones and drier cheek areas well.',
      },
    ],
  },
  {
    slug: 'sensitive',
    name: 'Sensitive Skin',
    shortLabel: 'Sensitive',
    headline: 'Gentle Skincare & Facial Kits for Sensitive Skin',
    description:
      'Calm redness, irritation, and reactivity with soothing, dermatologist-tested skincare picks. Every Beauty Looks Mumbai product is 100% genuine and sourced directly from trusted distributors.',
    metaDescription:
      'Discover gentle facial kits, calming masks, and mild cleansers for sensitive skin online in India. Authentic products delivered safely from Mumbai.',
    tips: [
      'Always do a 24-hour patch test behind the ear or on your inner forearm before first use.',
      'Choose soothing botanicals like aloe vera, chamomile, rose water, and centella.',
      'Keep your routine simple: gentle cleanser, calming serum, moisturizer, and sunscreen.',
      'Avoid overly strong fragrances, rough physical scrubs, and layering too many actives at once.',
    ],
    faqs: [
      {
        question: 'Can I do an at-home facial if I have sensitive skin?',
        answer:
          'Yes, choose a mild soothing facial kit, shorten the exfoliation step to gentle pressure, and always patch-test products 24 hours in advance.',
      },
      {
        question: 'What should I do if a product causes tingling or redness?',
        answer:
          'Rinse immediately with cool water, pause active treatments, and apply a plain soothing moisturizer until your skin barrier feels calm again.',
      },
    ],
  },
  {
    slug: 'all',
    name: 'All Skin Types',
    shortLabel: 'All Skin Types',
    headline: 'Skincare & Facial Kits for All Skin Types',
    description:
      'Crowd-favorite, versatile beauty essentials formulated to work harmoniously for almost every skin type. Perfect for gifting, beginner routines, and effortless at-home salon care across India.',
    metaDescription:
      'Shop versatile facial kits, serums, masks, and daily cosmetics suitable for all skin types online in India. 100% authentic with Mumbai & Pan-India delivery.',
    tips: [
      'Start with the basics: a mild cleanser, targeted serum, reliable moisturizer, and daily SPF.',
      'Read step-by-step facial kit instructions carefully for salon-like results at home.',
      'Consistency beats complexity — simple daily care delivers lasting radiance.',
      'Patch-test any new formula if you have a history of sensitivities.',
    ],
    faqs: [
      {
        question: 'Are "All Skin Types" products suitable for beginners?',
        answer:
          'Yes! They are balanced formulas designed to deliver glow, hydration, and gentle cleansing without overwhelming any particular skin type.',
      },
      {
        question: 'Do you deliver across India from Mumbai?',
        answer:
          'Yes! Orders ship from our Mumbai hub (400080) with 1–4 day delivery in Mumbai, Navi Mumbai, and Thane (subject to availability and other factors) and 6–10 day standard shipping Pan-India. Free shipping applies over ₹499.',
      },
    ],
  },
];

export function getSkinTypeBySlug(slug: string): SkinTypeInfo | undefined {
  return SKIN_TYPES.find((item) => item.slug === slug.toLowerCase());
}
