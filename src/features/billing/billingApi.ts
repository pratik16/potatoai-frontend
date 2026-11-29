import { settingsApi } from '../settings/settingsApi';
import type { CreditPack, CreditPurchase, ExpiringCredits } from '../../types/billing.types';

/**
 * F038 credit packs (contract phase4.md §6). Packs are the only thing sold (§8).
 * Checkout errors: 404 PACK_NOT_FOUND, 403 EMAIL_NOT_VERIFIED, 503 BILLING_UNAVAILABLE.
 */
export const billingApi = settingsApi
  .enhanceEndpoints({ addTagTypes: ['Billing'] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getPacks: builder.query<CreditPack[], void>({
        query: () => '/billing/packs',
        transformResponse: (r: { packs: CreditPack[] }) => r.packs ?? [],
      }),
      createPackCheckout: builder.mutation<{ checkout_url: string }, string>({
        query: (code) => ({ url: `/billing/packs/${encodeURIComponent(code)}/checkout`, method: 'POST' }),
      }),
      getPurchases: builder.query<CreditPurchase[], void>({
        query: () => '/billing/purchases',
        transformResponse: (r: { purchases?: CreditPurchase[]; data?: CreditPurchase[] } | CreditPurchase[]) =>
          Array.isArray(r) ? r : r.purchases ?? r.data ?? [],
        providesTags: ['Billing'],
      }),
      getExpiringCredits: builder.query<ExpiringCredits, void>({
        query: () => '/billing/credits/expiring',
        providesTags: ['Billing'],
      }),
    }),
  });

export const {
  useGetPacksQuery,
  useCreatePackCheckoutMutation,
  useGetPurchasesQuery,
  useGetExpiringCreditsQuery,
} = billingApi;

/** "A$5" / "A$12.50": the currency stays visible (prices are AUD, §6). */
export function formatPrice(cents: number, currency: string): string {
  const whole = cents % 100 === 0;
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(whole ? 0 : 2)} ${currency}`;
  }
}

/** Purchased credits expire this long after payment (owner decision 2026-11-29). */
export const EXPIRY_COPY = 'Credits expire 12 months after purchase';

/** "12 March 2027". */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Leaves for Stripe Checkout (a full page load; Stripe sends the user back to /usage). */
export function goToCheckout(url: string): void {
  window.location.assign(url);
}

/** "3,000": exact, as packs are sold (formatCredits' "3.0k" is for tight spaces). */
export function credits(n: number | null | undefined): string {
  return n == null ? '—' : Math.floor(n).toLocaleString('en');
}
