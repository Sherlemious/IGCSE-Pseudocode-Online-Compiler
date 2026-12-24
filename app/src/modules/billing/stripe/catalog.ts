import { MONTH_PASS, PASS_CATALOG, type PassDef, type PassKind } from '../paddle/passes';

/**
 * The Stripe catalog. Every price is found by its **lookup key**, which is the
 * same in test and live mode, so no Stripe price id is ever stored in code. The
 * seed script (`prisma/seedStripe.ts`) creates the prices with these keys.
 * /pricing reads its amounts from here too, so the page and checkout agree.
 *
 * Amounts are USD cents and tax-inclusive (the page shows one figure in every
 * country), matching the Paddle catalog in docs/paddle-catalog.md. Stripe is the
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

export type ResolvedPrice =
  | { type: 'tier'; slug: string; interval: BillingInterval }
  | { type: 'pass'; pass: PassDef };

const PASSES_BY_KIND: Record<PassKind, PassDef> = {
  month: MONTH_PASS,
  may_june: PASS_CATALOG.find((p) => p.kind === 'may_june')!,
  oct_nov: PASS_CATALOG.find((p) => p.kind === 'oct_nov')!,
};

/** Reverse of the key helpers. Null for anything that is not one of our keys. */
export function resolvePriceKey(key: string | null | undefined): ResolvedPrice | null {
  if (!key) return null;
  const tier = /^tier_([a-z]+)_(month|year)$/.exec(key);
  if (tier && TIER_PRICES_USD_CENTS[tier[1]]) {
    return { type: 'tier', slug: tier[1], interval: tier[2] as BillingInterval };
  }
  const pass = /^pass_(month|may_june|oct_nov)$/.exec(key);
  if (pass) return { type: 'pass', pass: PASSES_BY_KIND[pass[1] as PassKind] };
  return null;
}

/** Every lookup key the seed script creates, with its amount in USD cents. */
export function allCatalogPrices(): Array<{ key: string; cents: number; recurring: BillingInterval | null }> {
  const out: Array<{ key: string; cents: number; recurring: BillingInterval | null }> = [];
  for (const [slug, p] of Object.entries(TIER_PRICES_USD_CENTS)) {
    out.push({ key: tierPriceKey(slug, 'month'), cents: p.month, recurring: 'month' });
    out.push({ key: tierPriceKey(slug, 'year'), cents: p.year, recurring: 'year' });
  }
  for (const [kind, cents] of Object.entries(PASS_PRICES_USD_CENTS)) {
    out.push({ key: passPriceKey(kind as PassKind), cents, recurring: null });
  }
  return out;
}
