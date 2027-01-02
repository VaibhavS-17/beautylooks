// Pure GST tax-invoice calculation helpers (CGST Rule 46 compliant).
// Client-safe: contains no server-only imports or database calls.
// Uses Trade Name only (no legal name or bank account / IFSC details).

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export interface SellerGstSettings {
  tradeName: string;
  gstin: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
  sellerState: string;
  sellerStateCode: string;
  defaultHsnCode: string;
  defaultGstRate: number;
}

export const DEFAULT_SELLER_GST_SETTINGS: SellerGstSettings = {
  tradeName: 'BEAUTY LOOKS',
  gstin: '27AFXPT1740C1Z6',
  businessAddress:
    'Room No. 4, Girjabai Chawl, Nahur Village Road, Mulund (W), Mumbai, Maharashtra 400080',
  businessPhone: '',
  businessEmail: 'beautylooksmumbai@gmail.com',
  sellerState: 'Maharashtra',
  sellerStateCode: '27',
  defaultHsnCode: '3304',
  defaultGstRate: 18,
};

/**
 * Raw snake_case shape from public.site_settings (subset needed for GST invoices).
 */
export interface RawSiteSettingsGst {
  trade_name?: string | null;
  gstin?: string | null;
  business_address?: string | null;
  business_phone?: string | null;
  seller_state?: string | null;
  seller_state_code?: string | null;
  default_hsn_code?: string | null;
  default_gst_rate?: number | string | null;
  whatsapp_support_number?: string | null;
}

export const INDIAN_STATE_CODES: Record<string, string> = {
  'jammu and kashmir': '01',
  'himachal pradesh': '02',
  punjab: '03',
  chandigarh: '04',
  uttarakhand: '05',
  uttaranchal: '05',
  haryana: '06',
  delhi: '07',
  'nct of delhi': '07',
  'new delhi': '07',
  rajasthan: '08',
  'uttar pradesh': '09',
  bihar: '10',
  sikkim: '11',
  'arunachal pradesh': '12',
  nagaland: '13',
  manipur: '14',
  mizoram: '15',
  tripura: '16',
  meghalaya: '17',
  assam: '18',
  'west bengal': '19',
  jharkhand: '20',
  odisha: '21',
  orissa: '21',
  chhattisgarh: '22',
  'madhya pradesh': '23',
  gujarat: '24',
  'daman and diu': '26',
  'dadra and nagar haveli': '26',
  'dadra and nagar haveli and daman and diu': '26',
  maharashtra: '27',
  'andhra pradesh': '37',
  karnataka: '29',
  goa: '30',
  lakshadweep: '31',
  kerala: '32',
  'tamil nadu': '33',
  puducherry: '34',
  pondicherry: '34',
  'andaman and nicobar islands': '35',
  'andaman and nicobar': '35',
  telangana: '36',
  ladakh: '38',
};

export function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatIndianPhoneDisplay(phone?: string | null): string {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91 ${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits}`;
  }
  return raw;
}

export function formatShortOrderId(orderId: string): string {
  const clean = String(orderId || '').trim().replace(/^#/, '');
  return clean ? `#${clean.slice(0, 8).toUpperCase()}` : '';
}

export function normalizeGstRate(raw: unknown, fallback = DEFAULT_SELLER_GST_SETTINGS.defaultGstRate): number {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 28) return fallback;
  return round2(num);
}

export function normalizeHsnCode(raw: unknown, fallback = DEFAULT_SELLER_GST_SETTINGS.defaultHsnCode): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 8);
  return clean || fallback;
}

export function isValidGstin(value: string): boolean {
  return GSTIN_REGEX.test(value.trim().toUpperCase());
}

export function normalizeStateNameKey(state?: string | null): string {
  return (state || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getIndianStateCode(state?: string | null): string | null {
  const raw = (state || '').trim();
  if (!raw) return null;
  if (/^\d{2}$/.test(raw)) return raw;
  const key = normalizeStateNameKey(raw);
  return key ? INDIAN_STATE_CODES[key] ?? null : null;
}

export function resolveSellerGstSettings(
  raw?: RawSiteSettingsGst | Partial<SellerGstSettings> | null
): SellerGstSettings {
  if (!raw) return { ...DEFAULT_SELLER_GST_SETTINGS };

  const asRaw = raw as RawSiteSettingsGst;
  const asCamel = raw as Partial<SellerGstSettings>;

  const tradeName =
    (asCamel.tradeName ?? asRaw.trade_name)?.trim() || DEFAULT_SELLER_GST_SETTINGS.tradeName;
  const rawGstin = (asCamel.gstin ?? asRaw.gstin)?.trim().toUpperCase() || '';
  const gstin = rawGstin && isValidGstin(rawGstin) ? rawGstin : DEFAULT_SELLER_GST_SETTINGS.gstin;
  const businessAddress =
    (asCamel.businessAddress ?? asRaw.business_address)?.trim() ||
    DEFAULT_SELLER_GST_SETTINGS.businessAddress;
  const businessPhone =
    (asCamel.businessPhone ?? asRaw.business_phone ?? asRaw.whatsapp_support_number)?.trim() ||
    DEFAULT_SELLER_GST_SETTINGS.businessPhone;
  const businessEmail =
    asCamel.businessEmail?.trim() || DEFAULT_SELLER_GST_SETTINGS.businessEmail;
  const sellerState =
    (asCamel.sellerState ?? asRaw.seller_state)?.trim() || DEFAULT_SELLER_GST_SETTINGS.sellerState;
  const rawStateCode = (asCamel.sellerStateCode ?? asRaw.seller_state_code)?.trim() || '';
  const sellerStateCode = /^\d{2}$/.test(rawStateCode)
    ? rawStateCode
    : getIndianStateCode(sellerState) || DEFAULT_SELLER_GST_SETTINGS.sellerStateCode;
  const defaultHsnCode = normalizeHsnCode(
    asCamel.defaultHsnCode ?? asRaw.default_hsn_code,
    DEFAULT_SELLER_GST_SETTINGS.defaultHsnCode
  );
  const defaultGstRate = normalizeGstRate(
    asCamel.defaultGstRate ?? asRaw.default_gst_rate,
    DEFAULT_SELLER_GST_SETTINGS.defaultGstRate
  );

  return {
    tradeName,
    gstin,
    businessAddress,
    businessPhone,
    businessEmail,
    sellerState,
    sellerStateCode,
    defaultHsnCode,
    defaultGstRate,
  };
}

/**
 * Computes Indian Financial Year string (Apr 1 - Mar 31) in IST (UTC+5:30).
 * Example: Jan 2027 -> "26-27", Apr 2027 -> "27-28".
 * Matches public.assign_invoice_number() in Postgres.
 */
export function computeIndianFinancialYear(date: Date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  const istDate = new Date(istMs);
  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth() + 1; // 1..12
  const fyStart = month >= 4 ? year : year - 1;
  const startYY = String(fyStart % 100).padStart(2, '0');
  const endYY = String((fyStart + 1) % 100).padStart(2, '0');
  return `${startYY}-${endYY}`;
}

export interface PlaceOfSupplyInfo {
  stateName: string;
  stateCode: string | null;
  isIntraState: boolean;
  label: string;
}

export function resolvePlaceOfSupply(
  buyerState: string | null | undefined,
  sellerSettings: Pick<SellerGstSettings, 'sellerState' | 'sellerStateCode'>
): PlaceOfSupplyInfo {
  const cleanBuyerState = (buyerState || '').trim();
  const sellerCode = /^\d{2}$/.test(sellerSettings.sellerStateCode)
    ? sellerSettings.sellerStateCode
    : getIndianStateCode(sellerSettings.sellerState) || '27';

  if (!cleanBuyerState) {
    return {
      stateName: sellerSettings.sellerState,
      stateCode: sellerCode,
      isIntraState: true,
      label: `${sellerSettings.sellerState} (${sellerCode})`,
    };
  }

  const buyerCode = getIndianStateCode(cleanBuyerState);
  const isIntraState = buyerCode
    ? buyerCode === sellerCode
    : normalizeStateNameKey(cleanBuyerState) === normalizeStateNameKey(sellerSettings.sellerState);

  return {
    stateName: cleanBuyerState,
    stateCode: buyerCode,
    isIntraState,
    label: buyerCode ? `${cleanBuyerState} (${buyerCode})` : cleanBuyerState,
  };
}

export interface GstLineInput {
  name: string;
  unitPriceInclusive: number;
  quantity: number;
  gstRate?: number | null;
  hsnCode?: string | null;
  discountAmount?: number;
  image?: string;
}

export interface GstLineBreakdown {
  name: string;
  hsnCode: string;
  quantity: number;
  unitPriceInclusive: number;
  grossTotal: number;
  discountAmount: number;
  lineTotal: number;
  gstRate: number;
  taxableValue: number;
  taxAmount: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  image?: string;
}

export interface HsnSummaryRow {
  hsnCode: string;
  gstRate: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
}

export interface InvoiceTotals {
  placeOfSupply: PlaceOfSupplyInfo;
  lines: GstLineBreakdown[];
  shippingBreakdown: GstLineBreakdown | null;
  hsnSummary: HsnSummaryRow[];
  rawItemsSubtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalTaxableValue: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalTax: number;
  grandTotal: number;
}

export function computeGstLineItem(params: {
  name: string;
  unitPriceInclusive: number;
  quantity: number;
  gstRate: number;
  hsnCode: string;
  isIntraState: boolean;
  discountAmount?: number;
  image?: string;
}): GstLineBreakdown {
  const quantity = Math.max(0, Number(params.quantity) || 0);
  const unitPriceInclusive = round2(Math.max(0, Number(params.unitPriceInclusive) || 0));
  const gstRate = normalizeGstRate(params.gstRate);
  const hsnCode = normalizeHsnCode(params.hsnCode);
  const grossTotal = round2(unitPriceInclusive * quantity);
  const discountAmount = round2(Math.min(grossTotal, Math.max(0, Number(params.discountAmount) || 0)));
  const lineTotal = round2(grossTotal - discountAmount);
  const taxableValue = gstRate === 0 ? lineTotal : round2(lineTotal / (1 + gstRate / 100));
  const taxAmount = round2(lineTotal - taxableValue);

  let cgstRate = 0;
  let sgstRate = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstRate = 0;
  let igstAmount = 0;

  if (params.isIntraState) {
    cgstRate = round2(gstRate / 2);
    sgstRate = round2(gstRate - cgstRate);
    cgstAmount = round2(taxAmount / 2);
    sgstAmount = round2(taxAmount - cgstAmount);
  } else {
    igstRate = gstRate;
    igstAmount = taxAmount;
  }

  return {
    name: params.name,
    hsnCode,
    quantity,
    unitPriceInclusive,
    grossTotal,
    discountAmount,
    lineTotal,
    gstRate,
    taxableValue,
    taxAmount,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    igstRate,
    igstAmount,
    image: params.image,
  };
}

/**
 * Computes GST-inclusive invoice breakdown with:
 * - Proportional order-level discount allocation (when orderTotal < subtotal + shippingFee)
 * - Intra-state CGST+SGST vs Inter-state IGST split
 * - Shipping GST using SAC 996812 at the principal (highest item) GST rate
 * - HSN/SAC summary table reconciling exactly to totals
 */
export function computeInvoiceTotals(params: {
  items: GstLineInput[];
  shippingFee?: number;
  orderTotal?: number;
  sellerSettings?: SellerGstSettings | RawSiteSettingsGst | null;
  buyerState?: string | null;
}): InvoiceTotals {
  const seller = resolveSellerGstSettings(params.sellerSettings);
  const placeOfSupply = resolvePlaceOfSupply(params.buyerState, seller);

  const normalizedItems = (params.items || []).map((item) => {
    const quantity = Math.max(0, Number(item.quantity) || 0);
    const unitPriceInclusive = round2(Math.max(0, Number(item.unitPriceInclusive) || 0));
    const gross = round2(unitPriceInclusive * quantity);
    return {
      ...item,
      quantity,
      unitPriceInclusive,
      gross,
      explicitDiscount: round2(Math.max(0, Number(item.discountAmount) || 0)),
      hsnCode: normalizeHsnCode(item.hsnCode, seller.defaultHsnCode),
      gstRate: normalizeGstRate(item.gstRate, seller.defaultGstRate),
    };
  });

  const rawItemsSubtotal = round2(normalizedItems.reduce((sum, i) => sum + i.gross, 0));
  const explicitDiscountSum = round2(
    normalizedItems.reduce((sum, i) => sum + Math.min(i.gross, i.explicitDiscount), 0)
  );
  const shippingFee = round2(
    params.shippingFee !== undefined
      ? Math.max(0, Number(params.shippingFee) || 0)
      : rawItemsSubtotal >= 499 || rawItemsSubtotal === 0
      ? 0
      : 49
  );

  // Determine order-level extra discount (coupons, 2% UPI discount, etc.)
  const netBeforeOrderDiscount = round2(rawItemsSubtotal - explicitDiscountSum + shippingFee);
  const orderLevelDiscount =
    params.orderTotal !== undefined && Number.isFinite(Number(params.orderTotal))
      ? round2(Math.max(0, netBeforeOrderDiscount - round2(Number(params.orderTotal))))
      : 0;

  // Allocate order-level discount proportionally across positive-net items
  const lineNets = normalizedItems.map((i) => round2(Math.max(0, i.gross - Math.min(i.gross, i.explicitDiscount))));
  const totalNet = round2(lineNets.reduce((sum, n) => sum + n, 0));
  const allocatedDiscounts: number[] = normalizedItems.map(() => 0);

  if (orderLevelDiscount > 0 && totalNet > 0) {
    let remaining = Math.min(orderLevelDiscount, totalNet);
    let lastPositiveIdx = -1;
    lineNets.forEach((n, idx) => {
      if (n > 0) lastPositiveIdx = idx;
    });

    normalizedItems.forEach((_, idx) => {
      if (lineNets[idx] <= 0) return;
      if (idx === lastPositiveIdx) {
        allocatedDiscounts[idx] = round2(Math.min(lineNets[idx], remaining));
      } else {
        const share = round2((orderLevelDiscount * lineNets[idx]) / totalNet);
        const capped = round2(Math.min(lineNets[idx], share, remaining));
        allocatedDiscounts[idx] = capped;
        remaining = round2(remaining - capped);
      }
    });
  }

  const lines = normalizedItems.map((item, idx) =>
    computeGstLineItem({
      name: item.name,
      unitPriceInclusive: item.unitPriceInclusive,
      quantity: item.quantity,
      gstRate: item.gstRate,
      hsnCode: item.hsnCode,
      isIntraState: placeOfSupply.isIntraState,
      discountAmount: round2(item.explicitDiscount + allocatedDiscounts[idx]),
      image: item.image,
    })
  );

  // Principal supply GST rate for shipping (composite supply under Indian GST)
  const principalGstRate = lines.reduce(
    (max, l) => (l.gstRate > max ? l.gstRate : max),
    lines.length > 0 ? 0 : seller.defaultGstRate
  );

  const shippingBreakdown =
    shippingFee > 0
      ? computeGstLineItem({
          name: 'Shipping & Handling',
          unitPriceInclusive: shippingFee,
          quantity: 1,
          gstRate: principalGstRate,
          hsnCode: '996812',
          isIntraState: placeOfSupply.isIntraState,
        })
      : null;

  const allBreakdowns = shippingBreakdown ? [...lines, shippingBreakdown] : lines;

  // Build HSN/SAC summary grouped by (hsnCode, gstRate)
  const hsnMap = new Map<string, HsnSummaryRow>();
  for (const row of allBreakdowns) {
    const key = `${row.hsnCode}__${row.gstRate}`;
    const existing = hsnMap.get(key);
    if (existing) {
      existing.taxableValue = round2(existing.taxableValue + row.taxableValue);
      existing.cgstAmount = round2(existing.cgstAmount + row.cgstAmount);
      existing.sgstAmount = round2(existing.sgstAmount + row.sgstAmount);
      existing.igstAmount = round2(existing.igstAmount + row.igstAmount);
      existing.totalTax = round2(existing.totalTax + row.taxAmount);
    } else {
      hsnMap.set(key, {
        hsnCode: row.hsnCode,
        gstRate: row.gstRate,
        taxableValue: row.taxableValue,
        cgstAmount: row.cgstAmount,
        sgstAmount: row.sgstAmount,
        igstAmount: row.igstAmount,
        totalTax: row.taxAmount,
      });
    }
  }

  const totalDiscount = round2(lines.reduce((sum, l) => sum + l.discountAmount, 0));
  const totalTaxableValue = round2(allBreakdowns.reduce((sum, l) => sum + l.taxableValue, 0));
  const totalCgst = round2(allBreakdowns.reduce((sum, l) => sum + l.cgstAmount, 0));
  const totalSgst = round2(allBreakdowns.reduce((sum, l) => sum + l.sgstAmount, 0));
  const totalIgst = round2(allBreakdowns.reduce((sum, l) => sum + l.igstAmount, 0));
  const totalTax = round2(totalCgst + totalSgst + totalIgst);
  const grandTotal = round2(allBreakdowns.reduce((sum, l) => sum + l.lineTotal, 0));

  return {
    placeOfSupply,
    lines,
    shippingBreakdown,
    hsnSummary: Array.from(hsnMap.values()),
    rawItemsSubtotal,
    discountAmount: totalDiscount,
    shippingFee,
    totalTaxableValue,
    totalCgst,
    totalSgst,
    totalIgst,
    totalTax,
    grandTotal,
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  let remaining = Math.floor(Math.abs(num));
  const parts: string[] = [];

  const crores = Math.floor(remaining / 10_000_000);
  if (crores > 0) {
    parts.push(`${integerToIndianWords(crores)} Crore`);
    remaining %= 10_000_000;
  }

  const lakhs = Math.floor(remaining / 100_000);
  if (lakhs > 0) {
    parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
    remaining %= 100_000;
  }

  const thousands = Math.floor(remaining / 1_000);
  if (thousands > 0) {
    parts.push(`${twoDigitsToWords(thousands)} Thousand`);
    remaining %= 1_000;
  }

  const hundreds = Math.floor(remaining / 100);
  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
    remaining %= 100;
  }

  if (remaining > 0) {
    parts.push(twoDigitsToWords(remaining));
  }

  return parts.join(' ').trim();
}

export function amountInWordsINR(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return 'Rupees Zero Only';
  const rounded = round2(amount);
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `Rupees ${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `Rupees ${rupeeWords} Only`;
}
