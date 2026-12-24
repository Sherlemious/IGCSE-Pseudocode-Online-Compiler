/**
 * One-time Stripe setup for a mode: catalog, customer portal and, for live,
 * the webhook endpoint and the Worker's secrets.
 *
 *   npx tsx prisma/stripeGoLive.ts            # asks for the sk_live_ key (hidden)
 *   npx tsx prisma/stripeGoLive.ts --sandbox  # STRIPE_SECRET_KEY from .env, no webhook or secrets
 *
 * The live key is only passed to Stripe and to `wrangler secret put` through
 * stdin. It is never printed or written to disk. Safe to run again.
 */
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import Stripe from 'stripe';
import { TIER_PRICES_USD_CENTS, tierPriceKey } from '../src/modules/billing/stripe/catalog';

const SITE = 'https://pseudocode-compiler.sherlemious.com';
const WEBHOOK_URL = `${SITE}/api/stripe/webhook`;
const EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
];

function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Run this in a normal terminal so the key can be typed in.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let value = '';
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          reject(new Error('Cancelled.'));
          return;
        }
        if (ch === '\r' || ch === '\n') {
          stdin.off('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          resolve(value.trim());
          return;
        }
        value = ch === '\u007f' || ch === '\b' ? value.slice(0, -1) : value + ch;
      }
    };
    stdin.on('data', onData);
  });
}

function putSecret(name: string, value: string) {
  const result = spawnSync(`npx wrangler secret put ${name}`, { input: value, shell: true, stdio: ['pipe', 'ignore', 'inherit'] });
  if (result.status !== 0) throw new Error(`Could not save ${name} on the Worker. Run "npx wrangler login" and try again.`);
  console.log(`  ✔ Worker secret ${name}`);
}

async function ensurePortal(stripe: Stripe) {
  const products: Stripe.BillingPortal.ConfigurationCreateParams.Features.SubscriptionUpdate.Product[] = [];
  for (const slug of Object.keys(TIER_PRICES_USD_CENTS).filter((s) => s !== 'student')) {
    const prices = await stripe.prices.list({ lookup_keys: [tierPriceKey(slug, 'month'), tierPriceKey(slug, 'year')], active: true });
    products.push({ product: String(prices.data[0].product), prices: prices.data.map((p) => p.id) });
  }
  const params = {
    business_profile: { privacy_policy_url: `${SITE}/privacy`, terms_of_service_url: `${SITE}/terms` },
    default_return_url: `${SITE}/pricing`,
    features: {
      customer_update: { enabled: true, allowed_updates: ['address', 'name', 'tax_id'] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: { enabled: true, default_allowed_updates: ['price'], proration_behavior: 'always_invoice', products },
    },
  } satisfies Stripe.BillingPortal.ConfigurationCreateParams;
  const existing = (await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 })).data[0];
  if (existing) await stripe.billingPortal.configurations.update(existing.id, params);
  else await stripe.billingPortal.configurations.create(params);
  console.log(`  ✔ customer portal ${existing ? 'updated' : 'created'}`);
}

async function main() {
  const sandbox = process.argv.includes('--sandbox');
  const key = sandbox ? (process.env.STRIPE_SECRET_KEY ?? '') : await askHidden('Paste the sk_live_ key (hidden), then Enter: ');
  if (!key.startsWith(sandbox ? 'sk_test_' : 'sk_live_')) throw new Error(`Expected an ${sandbox ? 'sk_test_' : 'sk_live_'} key.`);

  const stripe = new Stripe(key);
  const account = await stripe.accounts.retrieveCurrent();
  console.log(`Account ${account.id} (${account.country}), payments ${account.charges_enabled ? 'on' : 'OFF'}, payouts ${account.payouts_enabled ? 'on' : 'OFF'}`);
  if (!account.charges_enabled) throw new Error('Stripe has not enabled payments on this account yet. Finish verification first.');
  const tax = await stripe.tax.settings.retrieve();
  if (tax.status !== 'active') throw new Error(`Stripe Tax is not set up (missing: ${tax.status_details.pending?.missing_fields?.join(', ')}). Checkout would fail.`);

  const seeded = spawnSync('npx tsx prisma/seedStripe.ts', { shell: true, stdio: 'inherit', env: { ...process.env, STRIPE_SECRET_KEY: key } });
  if (seeded.status !== 0) throw new Error('Creating the catalog failed.');
  await ensurePortal(stripe);

  if (!sandbox) {
    const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
    if (endpoints.data.some((e) => e.url === WEBHOOK_URL)) {
      console.log('  = webhook endpoint already exists; its secret was left as it is');
    } else {
      const endpoint = await stripe.webhookEndpoints.create({ url: WEBHOOK_URL, enabled_events: EVENTS });
      try {
        putSecret('STRIPE_WEBHOOK_SECRET', endpoint.secret!);
      } catch (err) {
        await stripe.webhookEndpoints.del(endpoint.id); // its secret is shown only once
        throw err;
      }
    }
    putSecret('STRIPE_SECRET_KEY', key);
  }
  console.log('Done. Payments stay off until PAYMENTS_PAUSED is set to false and deployed.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
