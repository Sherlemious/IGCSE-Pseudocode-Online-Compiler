/**
 * Regional pricing — **student prices only**. Teacher plans have no regional
 * amounts: schools pay the list price everywhere.
 *
 * Each region is its own Stripe price, found by a suffixed lookup key
 * (`pass_may_june_regional`, `pass_may_june_in`; see `stripe/catalog.ts`). The
 * country comes from the request on the server (`shared/http/country.ts`), both
 * for the price shown (`GET /api/billing/region`) and for the price charged
 * (`stripe/checkout.ts`), so the browser never chooses its own region.
 *
 * The 13 countries were seeded from the top-of-funnel geography (Sep 2026):
 * South & SE Asia, plus Egypt. The Maldives pays list.
 *
 * No imports here: both `paddle/passes.ts` and `stripe/catalog.ts` read it.
 */

export type PriceRegion = 'list' | 'regional' | 'in';

/** Countries on the lower USD price. India has its own rupee prices. */
const REGIONAL_COUNTRIES: ReadonlySet<string> = new Set([
  // South Asia
  'PK', // Pakistan
  'BD', // Bangladesh
  'LK', // Sri Lanka
  'NP', // Nepal
  // South-East Asia
  'TH', // Thailand
  'VN', // Vietnam
  'ID', // Indonesia
  'PH', // Philippines
  'MM', // Myanmar
  'KH', // Cambodia
  'LA', // Laos
  // Middle East & North Africa
  'EG', // Egypt
]);

/** The price region for an ISO 3166-1 alpha-2 country. Unknown countries pay list. */
export function priceRegionFor(country?: string | null): PriceRegion {
  const code = country?.trim().toUpperCase();
  if (!code) return 'list';
  if (code === 'IN') return 'in';
  return REGIONAL_COUNTRIES.has(code) ? 'regional' : 'list';
}

export interface RegionalStudentPrices {
  currency: 'USD' | 'INR';
  /** Minor units (cents, paise), tax included. */
  month: number;
  year: number;
  passes: { month: number; may_june: number; oct_nov: number };
}

/**
 * Rupees rather than converted dollars, because UPI only takes INR. After a
 * change here run `npx tsx prisma/seedStripe.ts`, once per Stripe mode.
 */
export const REGIONAL_STUDENT_PRICES: Record<Exclude<PriceRegion, 'list'>, RegionalStudentPrices> = {
  regional: { currency: 'USD', month: 99, year: 1199, passes: { month: 99, may_june: 799, oct_nov: 499 } },
  in: { currency: 'INR', month: 9900, year: 99900, passes: { month: 9900, may_june: 69900, oct_nov: 44900 } },
};
