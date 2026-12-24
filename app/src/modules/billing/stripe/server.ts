import Stripe from 'stripe';

let client: Stripe | null = null;

/**
 * Server-side Stripe client, authenticated with STRIPE_SECRET_KEY. Never import
 * this into a client component. Returns null when the key is not configured, so
 * callers can answer gracefully instead of throwing at module load.
 *
 * The fetch-based HTTP client is required on Cloudflare Workers (no Node http).
 */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  client ??= new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  return client;
}
