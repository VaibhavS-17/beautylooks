export interface FaqItem {
  category: string;
  question: string;
  answer: string;
}

export const FAQ_CATEGORIES = [
  'All',
  'Orders & Shipping',
  'Returns & Refunds',
  'Product & Formulation',
] as const;

export const FAQ_ITEMS: FaqItem[] = [
  {
    category: 'Orders & Shipping',
    question: 'How long does delivery take within Mumbai?',
    answer:
      'Delivery within Mumbai, Navi Mumbai, and Thane typically takes 1–4 days, subject to product availability and other factors. Orders over ₹499 qualify for complimentary standard shipping.',
  },
  {
    category: 'Orders & Shipping',
    question: 'Do you ship outside Mumbai?',
    answer:
      'Yes! While our flagship logistics center is based in Mumbai, we ship all across India. Pan-India delivery typically takes 6–10 days, depending on availability, courier serviceability, and your location.',
  },
  {
    category: 'Orders & Shipping',
    question: 'How can I track my order status?',
    answer:
      'Once your order is dispatched, you will receive an SMS and email notification with your live tracking link. You can also view real-time updates in your account order history.',
  },
  {
    category: 'Returns & Refunds',
    question: 'What is your return policy?',
    answer:
      'We accept returns of unopened, unused products in their original packaging within 7 days of delivery. Due to strict hygiene protocols for skincare and cosmetics, opened or tested items cannot be returned unless damaged in transit.',
  },
  {
    category: 'Returns & Refunds',
    question: 'What if I receive a damaged or incorrect product?',
    answer:
      'If your parcel arrives damaged or with an incorrect item, please contact our support team within 48 hours of delivery with clear photographs of the packaging and product. We will arrange a free replacement or instant refund.',
  },
  {
    category: 'Product & Formulation',
    question: 'Are Beauty Looks Mumbai products dermatologically tested?',
    answer:
      'Yes, every formula undergoes rigorous dermatological safety testing. However, we always recommend performing a patch test on the inner forearm 24 hours prior to full face application.',
  },
  {
    category: 'Product & Formulation',
    question: 'Are your products 100% vegan and cruelty-free?',
    answer:
      'Absolutely. We are proud to be 100% certified cruelty-free. We never test on animals at any stage of development, and our formulations are 100% vegan.',
  },
  {
    category: 'Product & Formulation',
    question: 'Can I layer these products with other skincare active ingredients?',
    answer:
      'Yes! Our serums, creams, and cleansers are formulated to integrate smoothly into any daily regimen. For best absorption, apply products from thinnest to thickest consistency.',
  },
];
