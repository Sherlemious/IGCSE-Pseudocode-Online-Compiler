import { MONTH_PASS, PASS_CATALOG, type PassDef, type PassKind } from '../paddle/passes';
import { REGIONAL_STUDENT_PRICES, type PriceRegion } from '../ppp';

/**
 * The Stripe catalog. Every price is found by its **lookup key**, which is the
 * same in test and live mode, so no Stripe price id is ever stored in code. The
 * seed script (`prisma/seedStripe.ts`) creates the prices with these keys.
 * /pricing reads its amounts from here too, so the page and checkout agree.
 *
 * Amounts are USD cents and tax-inclusive, matching the Paddle catalog in
 * docs/paddle-catalog.md. Student prices also have regional versions (`ppp.ts`)
 * under the same key plus `_regional` or `_in`. Stripe is the
 * source of truth at checkout; these numbers are what the seed script creates
 * and what the page shows before and without a network call.
 *
 * Existing Paddle subscribers keep their Paddle ids; nothing here touches them.
 */

export type BillingInterval = 'month' | 'year';

export interface TierPrice {
  month: number;
  year: number;
}

/** Self-serve tiers. Campus is contact-only and has no price. */
export const TIER_PRICES_USD_CENTS: Record<string, TierPrice> = {
  student: { month: 199, year: 1999 },
  small: { month: 400, year: 4000 },
  starter: { month: 750, year: 7500 },
  // Shown as "Classroom"; the slug `pro` is kept so entitlements resolve as before.
  pro: { month: 1200, year: 12000 },
  department: { month: 3900, year: 39000 },
  school: { month: 8900, year: 89000 },
};

/** One-time session passes, student-only. */
export const PASS_PRICES_USD_CENTS: Record<PassKind, number> = {
  month: 199,
  may_june: 1299,
  oct_nov: 799,
};

export function tierPriceKey(slug: string, interval: BillingInterval): string {
  return `tier_${slug}_${interval}`;
}

export function passPriceKey(kind: PassKind): string {
  return `pass_${kind}`;
}

/** The lookup key charged in a region. Teacher plans have no regional price, so their key never changes. */
export function regionalPriceKey(baseKey: string, region: PriceRegion): string {
  const isStudentPrice = baseKey.startsWith('pass_') || baseKey.startsWith('tier_student_');
  return region === 'list' || !isStudentPrice ? baseKey : `${baseKey}_${region}`;
}

export type ResolvedPrice = { region: PriceRegion } & (
  | { type: 'tier'; slug: string; interval: BillingInterval }
  | { type: 'pass'; pass: PassDef }
);

const PASSES_BY_KIND: Record<PassKind, PassDef> = {
  month: MONTH_PASS,
  may_june: PASS_CATALOG.find((p) => p.kind === 'may_june')!,
  oct_nov: PASS_CATALOG.find((p) => p.kind === 'oct_nov')!,
};

/** Reverse of the key helpers. Null for anything that is not one of our keys. */
export function resolvePriceKey(key: string | null | undefined): ResolvedPrice | null {
  if (!key) return null;
  const tier = /^tier_([a-z]+)_(month|year)(?:_(regional|in))?$/.exec(key);
  if (tier && Object.hasOwn(TIER_PRICES_USD_CENTS, tier[1]) && (!tier[3] || tier[1] === 'student')) {
    return {
      type: 'tier',
      slug: tier[1],
      interval: tier[2] as BillingInterval,
      region: (tier[3] as PriceRegion | undefined) ?? 'list',
    };
  }
  const pass = /^pass_(month|may_june|oct_nov)(?:_(regional|in))?$/.exec(key);
  if (pass) {
    return {
      type: 'pass',
      pass: PASSES_BY_KIND[pass[1] as PassKind],
      region: (pass[2] as PriceRegion | undefined) ?? 'list',
    };
  }
  return null;
}

export interface CatalogPrice {
  key: string;
  /** `metadata.catalog_key` of the Stripe product this price belongs to. */
  product: string;
  currency: 'USD' | 'INR';
  /** Minor units: cents or paise. */
  amount: number;
  recurring: BillingInterval | null;
}

/** Every price the seed script creates. */
export function allCatalogPrices(): CatalogPrice[] {
  const out: CatalogPrice[] = [];
  const add = (key: string, product: string, currency: CatalogPrice['currency'], amount: number, recurring: BillingInterval | null) =>
    out.push({ key, product, currency, amount, recurring });

  for (const [slug, p] of Object.entries(TIER_PRICES_USD_CENTS)) {
    add(tierPriceKey(slug, 'month'), `tier_${slug}`, 'USD', p.month, 'month');
    add(tierPriceKey(slug, 'year'), `tier_${slug}`, 'USD', p.year, 'year');
  }
  for (const [kind, cents] of Object.entries(PASS_PRICES_USD_CENTS)) {
    add(passPriceKey(kind as PassKind), `pass_${kind}`, 'USD', cents, null);
  }
  for (const [name, p] of Object.entries(REGIONAL_STUDENT_PRICES)) {
    const region = name as keyof typeof REGIONAL_STUDENT_PRICES;
    add(regionalPriceKey(tierPriceKey('student', 'month'), region), 'tier_student', p.currency, p.month, 'month');
    add(regionalPriceKey(tierPriceKey('student', 'year'), region), 'tier_student', p.currency, p.year, 'year');
    for (const [kind, amount] of Object.entries(p.passes)) {
      add(regionalPriceKey(passPriceKey(kind as PassKind), region), `pass_${kind}`, p.currency, amount, null);
    }
  }
  return out;
}
