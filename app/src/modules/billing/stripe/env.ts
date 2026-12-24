/**
 * Stripe environment, read from the secret key itself so the key and the
 * environment can never disagree (the Paddle code needed two variables that
 * had to match).
 *
 * `PricingTier.paddleEnv` (a legacy column name) holds these values for Stripe
 * rows, so Paddle and Stripe tiers can sit side by side.
 */

export type StripeEnv = 'stripe_test' | 'stripe_live';

export function stripeEnvForKey(key: string | undefined | null): StripeEnv {
  const k = (key ?? '').trim();
  if (/^(sk|rk)_live_/.test(k)) return 'stripe_live';
  if (/^(sk|rk)_test_/.test(k)) return 'stripe_test';
  throw new Error('STRIPE_SECRET_KEY must be a Stripe secret key starting with sk_test_ or sk_live_.');
}

/** The Stripe environment for this deployment. Throws when the key is missing or malformed. */
export function getStripeEnv(): StripeEnv {
  return stripeEnvForKey(process.env.STRIPE_SECRET_KEY);
}

/** Absolute site origin for Checkout return URLs. */
export function siteOrigin(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  return (fromEnv || 'https://pseudocode-compiler.sherlemious.com').replace(/\/+$/, '');
}
