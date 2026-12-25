import { allCatalogPrices, resolvePriceKey } from './catalog';
import { getStripe } from './server';
import { priceRegionFor, type PriceRegion } from '../ppp';

/** Regions whose prices have all been seen in Stripe. Only a yes is remembered. */
const seeded = new Set<PriceRegion>();

/**
 * The region a buyer is charged in. A region counts only once every one of its
 * prices exists in Stripe; until `prisma/seedStripe.ts` has run there, its
 * countries pay the list price. The page and checkout both ask here, so they
 * agree. Throws when Stripe can't be reached: a page may then show the list
 * price, but checkout must not charge it to someone who was shown less.
 */
export async function chargedRegion(country?: string | null): Promise<PriceRegion> {
  const region = priceRegionFor(country);
  if (region === 'list' || seeded.has(region)) return region;
  const stripe = getStripe();
  if (!stripe) return 'list';
  const keys = allCatalogPrices().map((p) => p.key).filter((key) => resolvePriceKey(key)?.region === region);
  // Stripe takes at most 10 lookup keys a call; a region has five.
  const { data } = await stripe.prices.list({ lookup_keys: keys, active: true, limit: keys.length });
  if (!keys.every((key) => data.some((price) => price.lookup_key === key))) return 'list';
  seeded.add(region);
  return region;
}
