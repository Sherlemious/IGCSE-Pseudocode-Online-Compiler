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
  allCatalogPrices,
  type CatalogPrice,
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

async function ensurePrice(stripe: Stripe, productId: string, price: CatalogPrice) {
  const currency = price.currency.toLowerCase();
  const label = `${price.key} (${(price.amount / 100).toFixed(2)} ${price.currency})`;
  const existing = await stripe.prices.list({ lookup_keys: [price.key], active: true, limit: 1 });
  const current = existing.data[0];
  if (current && current.unit_amount === price.amount && current.currency === currency) {
    console.log(`  = ${label} already there`);
    return;
  }
  await stripe.prices.create({
    product: productId,
    currency,
    unit_amount: price.amount,
    tax_behavior: 'inclusive',
    lookup_key: price.key,
    transfer_lookup_key: Boolean(current),
    metadata: { price_key: price.key },
    ...(price.recurring ? { recurring: { interval: price.recurring } } : {}),
  });
  console.log(`  + ${label}${current ? ' (replaced old amount)' : ''}`);
}

async function main() {
  const key = process.env.STRIPE_SECRET_KEY;
  const env = stripeEnvForKey(key);
  const stripe = new Stripe(key!);
  console.log(`Seeding ${env} catalog`);

  const products = new Map<string, string>();
  for (const slug of Object.keys(TIER_PRICES_USD_CENTS)) {
    const copy = TIER_COPY[slug as keyof typeof TIER_COPY];
    const taxCode = slug === 'student' ? TAX_PERSONAL : TAX_BUSINESS;
    const product = await ensureProduct(stripe, `tier_${slug}`, copy.name, copy.description, taxCode);
    products.set(`tier_${slug}`, product.id);
  }
  for (const kind of Object.keys(PASS_PRICES_USD_CENTS)) {
    const product = await ensureProduct(
      stripe,
      `pass_${kind}`,
      PASS_NAMES[kind as PassKind],
      'One-time student access to the paid learning path, practice questions and exam marking until the exam series ends.',
      TAX_PERSONAL,
    );
    products.set(`pass_${kind}`, product.id);
  }

  for (const price of allCatalogPrices()) {
    await ensurePrice(stripe, products.get(price.product)!, price);
  }

  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
