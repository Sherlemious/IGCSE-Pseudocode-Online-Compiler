import type Stripe from 'stripe';
import { PAYMENTS_PAUSED } from '../paymentsPaused';
import { findCheckoutContact, findStripeIds } from '../repo';
import { verifyPayForToken } from '../parentPay';
import { badRequest, conflict, forbidden, HttpError } from '@/shared/http/errors';
import { captureServerEvent } from '@/modules/telemetry/serverCapture';
import { regionalPriceKey, resolvePriceKey } from './catalog';
import { getStripeEnv, siteOrigin } from './env';
import { chargedRegion } from './region';
import { getStripe } from './server';

/**
 * Creates a Stripe Checkout Session (hosted page; the browser is redirected to
 * the returned URL). Replaces the Paddle overlay.
 *
 * Tax: `automatic_tax` makes Stripe Tax work out the rate from the buyer's
 * address, and `tax_id_collection` lets a school enter a VAT number. Prices are
 * created tax-inclusive (see seedStripe.ts).
 *
 * Region: the browser sends the list price key and the server swaps in the
 * regional one for the buyer's country (`region.ts`). A regional key sent by the
 * browser is refused.
 *
 * Everything we need to recognise the buyer later goes in `metadata`, which is
 * set here on the server, so the webhook can trust it (the signature proves the
 * event is Stripe's).
 */

export interface CheckoutUser {
  id: string;
  email: string | null;
  role: string | null;
}

export interface CheckoutInput {
  /** A list-price lookup key, e.g. `tier_small_year` or `pass_may_june`. */
  priceKey: string;
  /** The buyer's country as the server sees it (`requestCountry`), never from the request body. */
  country?: string | null;
  /** Where the click came from, kept for analytics. */
  from?: string | null;
  /** Signed parent-pay token: a parent paying for a student's pass. */
  payFor?: string | null;
  /** Signed-out buyer who chose "pay without an account". */
  guest?: { email?: string | null; role: 'STUDENT' | 'TEACHER' } | null;
}

export class CheckoutError extends HttpError {}

export async function createCheckout(user: CheckoutUser | null, input: CheckoutInput): Promise<{ url: string }> {
  if (PAYMENTS_PAUSED) {
    throw new CheckoutError(503, 'Payments are paused while we move to a new payment provider.', 'PAYMENTS_PAUSED');
  }
  const stripe = getStripe();
  if (!stripe) throw new CheckoutError(503, 'Payments are not configured.', 'NOT_CONFIGURED');

  const resolved = resolvePriceKey(input.priceKey);
  if (!resolved || resolved.region !== 'list') throw badRequest('Unknown plan.', 'UNKNOWN_PRICE');

  const payForId = input.payFor ? verifyPayForToken(input.payFor) : null;
  if (input.payFor && !payForId) throw badRequest('This payment link has expired.', 'PAY_LINK_INVALID');
  if (payForId && resolved.type !== 'pass') throw badRequest('That link is for a pass.', 'PAY_LINK_INVALID');

  // Student session passes are never sold to teachers for themselves. A parent
  // paying from a student's link may well be one.
  if (resolved.type === 'pass' && !payForId && user?.role === 'TEACHER') {
    throw forbidden('Session passes are for students.', 'PASS_FOR_STUDENTS');
  }
  if (!user && !payForId && !input.guest) throw new HttpError(401, 'Sign in to continue.', 'SIGN_IN_REQUIRED');

  const stripeIds = user && !payForId ? await findStripeIds(user.id) : null;
  if (resolved.type === 'tier' && stripeIds?.stripeSubscriptionId) {
    throw conflict('You already have a subscription. Change it under Manage subscription.', 'ALREADY_SUBSCRIBED');
  }

  const region = await chargedRegion(input.country);
  const chargedKey = regionalPriceKey(input.priceKey, region);
  const prices = await stripe.prices.list({ lookup_keys: [chargedKey], active: true, limit: 1 });
  const price = prices.data[0];
  // No fallback to the list price: the page has already shown the regional one.
  if (!price) throw new CheckoutError(503, 'This plan is not available yet.', 'PRICE_NOT_FOUND');

  const metadata: Record<string, string> = {
    price_key: input.priceKey,
    ...(chargedKey !== input.priceKey ? { price_region: region } : {}),
    ...(resolved.type === 'tier' ? { tier_slug: resolved.slug, interval: resolved.interval } : { pass_kind: resolved.pass.kind }),
    ...(user && !payForId ? { app_user_id: user.id } : {}),
    ...(payForId ? { pay_for: input.payFor! } : {}),
    ...(!user && input.guest ? { guest: 'true', intended_role: input.guest.role } : {}),
    ...(input.from ? { from: input.from.slice(0, 60) } : {}),
  };

  const customer = stripeIds?.stripeCustomerId ?? null;
  const origin = siteOrigin();
  const isPass = resolved.type === 'pass';
  const payPage = `${origin}/pay/${encodeURIComponent(input.payFor ?? '')}`;
  // `linked`: they came from one of our emails, so the account already exists.
  const guestParams = user ? '' : input.guest?.email ? '&guest=1&linked=1' : '&guest=1';

  const params: Stripe.Checkout.SessionCreateParams = {
    mode: isPass ? 'payment' : 'subscription',
    line_items: [{ price: price.id, quantity: 1 }],
    metadata,
    client_reference_id: user && !payForId ? user.id : undefined,
    automatic_tax: { enabled: true },
    tax_id_collection: { enabled: true },
    allow_promotion_codes: true,
    success_url: payForId ? `${payPage}?paid=1` : `${origin}/welcome?session_id={CHECKOUT_SESSION_ID}${guestParams}`,
    cancel_url: payForId ? payPage : `${origin}/pricing?payment=cancelled`,
    ...(isPass
      ? { invoice_creation: { enabled: true, invoice_data: { metadata } } }
      : { subscription_data: { metadata } }),
  };

  const email = payForId ? null : (user?.email ?? input.guest?.email ?? null);
  const newCustomer = {
    ...(email ? { customer_email: email } : {}),
    ...(isPass ? { customer_creation: 'always' as const } : {}),
  };
  const session = customer
    ? await stripe.checkout.sessions
        .create({ ...params, customer, customer_update: { address: 'auto', name: 'auto' } })
        .catch((err: unknown) => {
          // The saved customer is gone (deleted, or made in the other mode).
          if (!isMissingCustomer(err)) throw err;
          return stripe.checkout.sessions.create({ ...params, ...newCustomer });
        })
    : await stripe.checkout.sessions.create({ ...params, ...newCustomer });
  if (!session.url) throw new CheckoutError(502, 'Could not start checkout.', 'NO_CHECKOUT_URL');
  await captureCheckoutOpened(session, metadata, payForId, user);
  return { url: session.url };
}

function isMissingCustomer(err: unknown): boolean {
  const e = err as { code?: string; param?: string } | null;
  return e?.code === 'resource_missing' && e.param === 'customer';
}

/**
 * Sent from the server because ad blockers hide some buyers from PostHog. The
 * "checkout not finished" follow-up triggers on `checkout_opened`. A parent's
 * checkout is counted on the student without `$set`, so that follow-up never
 * goes out for a checkout the student did not open.
 */
async function captureCheckoutOpened(
  session: Stripe.Checkout.Session,
  metadata: Record<string, string>,
  payForId: string | null,
  user: CheckoutUser | null,
) {
  const base = {
    transaction_id: session.id,
    price_id: metadata.price_key,
    price_region: metadata.price_region ?? 'list',
    currency: session.currency ?? null,
    total: session.amount_total ?? null,
    billing_env: getStripeEnv(),
    source: metadata.from ?? null,
  };
  if (payForId) {
    await captureServerEvent(payForId, 'parent_checkout_opened', base);
    return;
  }
  const contact = user ? await findCheckoutContact(user.id) : null;
  if (!contact?.email) return;
  await captureServerEvent(contact.id, 'checkout_opened', {
    ...base,
    tier: metadata.tier_slug ?? metadata.pass_kind,
    sku_type: metadata.pass_kind ? 'session_pass' : 'subscription',
    role: contact.role,
    email: contact.email,
    name: contact.name ?? null,
    $set: { email: contact.email, ...(contact.name ? { name: contact.name } : {}) },
  });
}
