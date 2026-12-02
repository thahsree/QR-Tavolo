export type SubscriptionPlanId = 'starter' | 'pro' | 'enterprise';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type BillingRegionCode = 'IN' | 'AE' | 'US' | 'GB' | 'EU' | 'SG';
export type SubscriptionPaymentMethodId = 'UPI' | 'CARD' | 'NETBANKING' | 'BANK_TRANSFER';

export interface SubscriptionPlanDefinition {
  id: SubscriptionPlanId;
  name: string;
  shortName: string;
  capacityLimit: string;
  activeCountLabel: string;
  monthlyPricesByCurrency: Record<string, number>;
  features: string[];
  ctaLabel: string;
  isRecommendedUpgrade?: boolean;
}

export interface TaxLineItem {
  label: string;
  ratePercent: number;
  amount: number;
}

export interface BillingPaymentMethodOption {
  id: SubscriptionPaymentMethodId;
  title: string;
  subtitle: string;
  badge?: string;
}

export interface BillingRegionProfile {
  regionCode: BillingRegionCode;
  countryName: string;
  currency: string;
  locale: string;
  taxMode: 'SPLIT_GST' | 'SINGLE_TAX';
  taxTitle: string;
  taxRatePercent: number;
  taxCodeNote: string;
  taxIdLabel: string;
  taxIdPlaceholder: string;
  taxIdHelper: string;
  taxIdPattern?: RegExp;
  taxIdErrorText?: string;
  paymentMethods: BillingPaymentMethodOption[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanDefinition[] = [
  {
    id: 'starter',
    name: 'Starter Cafe & Dine',
    shortName: 'Starter',
    capacityLimit: 'Up to 15 Tables',
    activeCountLabel: 'Up to 15 Tables',
    monthlyPricesByCurrency: {
      INR: 1499,
      USD: 19,
      AED: 69,
      GBP: 15,
      EUR: 18,
      SGD: 25,
    },
    features: [
      '15 Dine-in tables with QR ordering',
      '2 Staff logins (Biller & Kitchen)',
      'Standard thermal receipt printer sync',
    ],
    ctaLabel: 'Switch to Starter',
  },
  {
    id: 'pro',
    name: 'Pro Restaurant & Hotel',
    shortName: 'Pro',
    capacityLimit: 'Up to 50 Tables & Hotel Rooms',
    activeCountLabel: 'Up to 50 Spaces',
    monthlyPricesByCurrency: {
      INR: 2999,
      USD: 39,
      AED: 139,
      GBP: 29,
      EUR: 35,
      SGD: 49,
    },
    features: [
      '50 Dining tables + Hotel rooms',
      'Room-service QR + Dine-in QR stands',
      'Unlimited staff accounts with RBAC',
      'Live KDS kitchen tickets & auto-print',
      'Item analytics, categories & inventory',
    ],
    ctaLabel: 'Switch to Pro',
  },
  {
    id: 'enterprise',
    name: 'Enterprise Multi-Chain',
    shortName: 'Enterprise',
    capacityLimit: 'Unlimited Tables & Hotel Rooms',
    activeCountLabel: 'Unlimited Spaces',
    monthlyPricesByCurrency: {
      INR: 5999,
      USD: 79,
      AED: 279,
      GBP: 59,
      EUR: 69,
      SGD: 99,
    },
    features: [
      'Unlimited tables & rooms across all branches',
      'Centralized multi-outlet admin & analytics',
      'Custom hotel branding & white-label domain',
      'Dedicated 24/7 Account Manager & Priority Hotline',
    ],
    ctaLabel: 'Upgrade to Enterprise',
    isRecommendedUpgrade: true,
  },
];

export const BILLING_REGION_PROFILES: Record<BillingRegionCode, BillingRegionProfile> = {
  IN: {
    regionCode: 'IN',
    countryName: 'India',
    currency: 'INR',
    locale: 'en-IN',
    taxMode: 'SPLIT_GST',
    taxTitle: 'GST (18% SaaS Standard)',
    taxRatePercent: 18,
    taxCodeNote: 'SAC 998314 • B2B GST Input Credit eligible',
    taxIdLabel: 'GSTIN (Optional)',
    taxIdPlaceholder: 'e.g. 27AABCU9603R1ZM',
    taxIdHelper: 'Enter your 15-character GSTIN to receive a B2B GST Tax Invoice.',
    taxIdPattern: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
    taxIdErrorText: 'Enter a valid 15-character GSTIN (e.g. 27AABCU9603R1ZM).',
    paymentMethods: [
      {
        id: 'UPI',
        title: 'UPI Instant Pay / AutoPay',
        subtitle: 'Google Pay, PhonePe, Paytm, BHIM',
        badge: 'POPULAR',
      },
      {
        id: 'CARD',
        title: 'Credit / Debit Card',
        subtitle: 'Visa, Mastercard, RuPay Corporate',
      },
      {
        id: 'NETBANKING',
        title: 'NetBanking',
        subtitle: 'HDFC, ICICI, SBI, Axis & 40+ banks',
      },
    ],
  },
  AE: {
    regionCode: 'AE',
    countryName: 'United Arab Emirates',
    currency: 'AED',
    locale: 'en-AE',
    taxMode: 'SINGLE_TAX',
    taxTitle: 'UAE VAT (5%)',
    taxRatePercent: 5,
    taxCodeNote: 'Tax invoice issued in AED',
    taxIdLabel: 'VAT TRN (Optional)',
    taxIdPlaceholder: '15-digit Tax Registration Number',
    taxIdHelper: 'Add your UAE Federal Tax Authority TRN for corporate invoices.',
    paymentMethods: [
      { id: 'CARD', title: 'Corporate / Credit Card', subtitle: 'Visa, Mastercard, Amex', badge: 'INSTANT' },
      { id: 'BANK_TRANSFER', title: 'Bank Transfer (IBAN)', subtitle: 'Direct settlement invoice' },
    ],
  },
  US: {
    regionCode: 'US',
    countryName: 'United States',
    currency: 'USD',
    locale: 'en-US',
    taxMode: 'SINGLE_TAX',
    taxTitle: 'Estimated Sales Tax (0%)',
    taxRatePercent: 0,
    taxCodeNote: 'SaaS tax varies by state billing jurisdiction',
    taxIdLabel: 'Tax Exempt / EIN (Optional)',
    taxIdPlaceholder: 'e.g. 12-3456789',
    taxIdHelper: 'Printed on PDF receipts for accounting & bookkeeping.',
    paymentMethods: [
      { id: 'CARD', title: 'Credit / Debit Card', subtitle: 'Visa, Mastercard, Amex, Discover', badge: 'INSTANT' },
      { id: 'BANK_TRANSFER', title: 'ACH Bank Transfer', subtitle: 'US checking / corporate account' },
    ],
  },
  GB: {
    regionCode: 'GB',
    countryName: 'United Kingdom',
    currency: 'GBP',
    locale: 'en-GB',
    taxMode: 'SINGLE_TAX',
    taxTitle: 'UK VAT (20%)',
    taxRatePercent: 20,
    taxCodeNote: 'VAT-compliant UK SaaS receipt',
    taxIdLabel: 'VAT Registration No. (Optional)',
    taxIdPlaceholder: 'e.g. GB123456789',
    taxIdHelper: 'Required only if reclaiming UK input VAT.',
    paymentMethods: [
      { id: 'CARD', title: 'Credit / Debit Card', subtitle: 'Visa, Mastercard, Amex', badge: 'INSTANT' },
      { id: 'BANK_TRANSFER', title: 'Faster Payments / BACS', subtitle: 'GBP business bank transfer' },
    ],
  },
  EU: {
    regionCode: 'EU',
    countryName: 'European Union',
    currency: 'EUR',
    locale: 'en-IE',
    taxMode: 'SINGLE_TAX',
    taxTitle: 'EU VAT (19%)',
    taxRatePercent: 19,
    taxCodeNote: 'Reverse-charge applies when valid EU VAT ID is supplied',
    taxIdLabel: 'EU VAT ID (Optional)',
    taxIdPlaceholder: 'e.g. DE123456789',
    taxIdHelper: 'Supply your VIES VAT ID for cross-border B2B invoicing.',
    paymentMethods: [
      { id: 'CARD', title: 'Credit / Debit Card', subtitle: 'Visa, Mastercard, Amex', badge: 'INSTANT' },
      { id: 'BANK_TRANSFER', title: 'SEPA Bank Transfer', subtitle: 'EUR IBAN direct debit / transfer' },
    ],
  },
  SG: {
    regionCode: 'SG',
    countryName: 'Singapore',
    currency: 'SGD',
    locale: 'en-SG',
    taxMode: 'SINGLE_TAX',
    taxTitle: 'Singapore GST (9%)',
    taxRatePercent: 9,
    taxCodeNote: 'Overseas vendor / local GST compliant invoice',
    taxIdLabel: 'GST Reg. / UEN (Optional)',
    taxIdPlaceholder: 'e.g. 201912345A',
    taxIdHelper: 'Printed on your monthly SGD tax receipt.',
    paymentMethods: [
      { id: 'CARD', title: 'Credit / Debit Card', subtitle: 'Visa, Mastercard, Amex', badge: 'INSTANT' },
      { id: 'BANK_TRANSFER', title: 'FAST / Corporate GIRO', subtitle: 'SGD bank settlement' },
    ],
  },
};

export const BILLING_REGION_LIST: BillingRegionProfile[] = [
  BILLING_REGION_PROFILES.IN,
  BILLING_REGION_PROFILES.AE,
  BILLING_REGION_PROFILES.US,
  BILLING_REGION_PROFILES.GB,
  BILLING_REGION_PROFILES.EU,
  BILLING_REGION_PROFILES.SG,
];

const CURRENCY_TO_REGION: Record<string, BillingRegionCode> = {
  INR: 'IN',
  AED: 'AE',
  USD: 'US',
  GBP: 'GB',
  EUR: 'EU',
  SGD: 'SG',
};

export function resolveRegionFromCurrency(currency?: string): BillingRegionCode {
  const code = String(currency || 'INR').trim().toUpperCase();
  return CURRENCY_TO_REGION[code] || 'IN';
}

export function formatMoney(
  amount: number,
  currency: string = 'INR',
  locale: string = 'en-IN',
  fractionDigits: number = 2
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(amount);
  } catch {
    const symbol = currency === 'INR' ? '₹' : `${currency} `;
    return `${symbol}${amount.toFixed(fractionDigits)}`;
  }
}

export function getPlanMonthlyPrice(
  plan: SubscriptionPlanDefinition,
  regionCode: BillingRegionCode
): number {
  const profile = BILLING_REGION_PROFILES[regionCode];
  return (
    plan.monthlyPricesByCurrency[profile.currency] ??
    plan.monthlyPricesByCurrency.INR ??
    0
  );
}

export interface SubscriptionOrderBreakdown {
  currency: string;
  locale: string;
  monthlyUnitPrice: number;
  listTotalBeforeCycleDiscount: number;
  annualSavings: number;
  subtotal: number;
  taxLines: TaxLineItem[];
  totalTax: number;
  grandTotal: number;
  effectiveMonthlyRate: number;
}

const ANNUAL_BILLABLE_MONTHS = 10; // 2 months free on annual billing (~17% off)

export function computeSubscriptionOrderBreakdown(
  plan: SubscriptionPlanDefinition,
  cycle: BillingCycle,
  regionCode: BillingRegionCode
): SubscriptionOrderBreakdown {
  const profile = BILLING_REGION_PROFILES[regionCode];
  const monthlyUnitPrice = getPlanMonthlyPrice(plan, regionCode);

  const isAnnual = cycle === 'ANNUAL';
  const listTotalBeforeCycleDiscount = isAnnual ? monthlyUnitPrice * 12 : monthlyUnitPrice;
  const subtotal = isAnnual ? monthlyUnitPrice * ANNUAL_BILLABLE_MONTHS : monthlyUnitPrice;
  const annualSavings = Math.max(0, listTotalBeforeCycleDiscount - subtotal);

  const taxLines: TaxLineItem[] = [];
  if (profile.taxMode === 'SPLIT_GST') {
    const halfRate = profile.taxRatePercent / 2;
    const cgst = Math.round(subtotal * (halfRate / 100) * 100) / 100;
    const sgst = Math.round(subtotal * (halfRate / 100) * 100) / 100;
    taxLines.push({ label: `CGST (${halfRate}%)`, ratePercent: halfRate, amount: cgst });
    taxLines.push({ label: `SGST (${halfRate}%)`, ratePercent: halfRate, amount: sgst });
  } else {
    const taxAmount = Math.round(subtotal * (profile.taxRatePercent / 100) * 100) / 100;
    taxLines.push({
      label: profile.taxTitle,
      ratePercent: profile.taxRatePercent,
      amount: taxAmount,
    });
  }

  const totalTax = Math.round(taxLines.reduce((acc, l) => acc + l.amount, 0) * 100) / 100;
  const grandTotal = Math.round((subtotal + totalTax) * 100) / 100;
  const effectiveMonthlyRate = isAnnual ? grandTotal / 12 : grandTotal;

  return {
    currency: profile.currency,
    locale: profile.locale,
    monthlyUnitPrice,
    listTotalBeforeCycleDiscount,
    annualSavings,
    subtotal,
    taxLines,
    totalTax,
    grandTotal,
    effectiveMonthlyRate,
  };
}
