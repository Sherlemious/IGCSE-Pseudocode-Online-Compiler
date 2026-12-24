/**
 * Create the Stripe catalog (products + prices).
 *
 *   npx tsx prisma/seedStripe.ts
 *
 * The mode follows STRIPE_SECRET_KEY: an sk_test_ key writes to the sandbox, an
 * sk_live_ key writes to the real account. Prices are found by lookup key, so
 * running it twice changes nothing. If an amount changed in catalog.ts a new
 * price is created and takes over the lookup key (Stripe prices are immutable).
 */
import 'dotenv/config';
import Stripe from 'stripe';
import { TIER_COPY } from '../src/modules/billing/tierCopy';
import {
  PASS_PRICES_USD_CENTS,
  TIER_PRICES_USD_CENTS,
  passPriceKey,
  tierPriceKey,
} from '../src/modules/billing/stripe/catalog';
import { stripeEnvForKey } from '../src/modules/billing/stripe/env';
import type { PassKind } from '../src/modules/billing/paddle/passes';

// Stripe tax codes: SaaS personal use (students) and SaaS business use (teachers).
const TAX_PERSONAL = 'txcd_10103000';
const TAX_BUSINESS = 'txcd_10103001';

const PASS_NAMES: Record<PassKind, string> = {
  month: 'Student 1-month pass',
  may_june: 'Student May/June session pass',
  oct_nov: 'Student Oct/Nov session pass',
};

async function ensureProduct(stripe: Stripe, key: string, name: string, description: string, taxCode: string) {
  const found = await stripe.products.search({ query: `metadata['catalog_key']:'${key}'`, limit: 1 });
  if (found.data[0]) return found.data[0];
  const created = await stripe.products.create({
    name,
    description: description.slice(0, 500),
    tax_code: taxCode,
    metadata: { catalog_key: key },
  });
  console.log(`  + product ${name}`);
  return created;
}

async function ensurePrice(
  stripe: Stripe,
  productId: string,
  lookupKey: string,
  cents: number,
  interval: 'month' | 'year' | null,
) {
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  const current = existing.data[0];
  if (current && current.unit_amount === cents && current.currency === 'usd') {
    console.log(`  = ${lookupKey} (${(cents / 100).toFixed(2)} USD) already there`);
    return;
  }
  await stripe.prices.create({
    product: productId,
    currency: 'usd',
    unit_amount: cents,
    tax_behavior: 'inclusive',
    lookup_key: lookupKey,
    transfer_lookup_key: Boolean(current),
    metadata: { price_key: lookupKey },
    ...(interval ? { recurring: { interval } } : {}),
  });
  console.log(`  + ${lookupKey} (${(cents / 100).toFixed(2)} USD)${current ? ' (replaced old amount)' : ''}`);
}

async function main() {
  const key = process.env.STRIPE_SECRET_KEY;
  const env = stripeEnvForKey(key);
  const stripe = new Stripe(key!);
  console.log(`Seeding ${env} catalog`);

  for (const [slug, price] of Object.entries(TIER_PRICES_USD_CENTS)) {
    const copy = TIER_COPY[slug as keyof typeof TIER_COPY];
    const taxCode = slug === 'student' ? TAX_PERSONAL : TAX_BUSINESS;
    const product = await ensureProduct(stripe, `tier_${slug}`, copy.name, copy.description, taxCode);
    await ensurePrice(stripe, product.id, tierPriceKey(slug, 'month'), price.month, 'month');
    await ensurePrice(stripe, product.id, tierPriceKey(slug, 'year'), price.year, 'year');
  }

  for (const [kind, cents] of Object.entries(PASS_PRICES_USD_CENTS)) {
    const product = await ensureProduct(
      stripe,
      `pass_${kind}`,
      PASS_NAMES[kind as PassKind],
      'One-time student access to the paid learning path, practice questions and exam marking until the exam series ends.',
      TAX_PERSONAL,
    );
    await ensurePrice(stripe, product.id, passPriceKey(kind as PassKind), cents, null);
  }

  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
