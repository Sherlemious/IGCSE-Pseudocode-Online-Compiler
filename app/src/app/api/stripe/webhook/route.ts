import { NextResponse } from 'next/server';
import {
  applyCheckoutCompleted,
  applySubscription,
  endSubscription,
} from '@/modules/billing/stripe/webhookHandlers';
import { claimStripeEvent, releaseStripeEvent } from '@/modules/billing/stripe/events';
import { getStripe } from '@/modules/billing/stripe/server';
import { logger } from '@/shared/lib/logger';
import type Stripe from 'stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Stripe webhook. Not wrapped in `route()`: Stripe needs the exact status codes
 * (400 for a bad signature, 500 to be retried), and the body must be read raw
 * for signature verification.
 *
 * Subscribe the endpoint to: checkout.session.completed,
 * checkout.session.async_payment_succeeded, customer.subscription.created,
 * customer.subscription.updated, customer.subscription.deleted.
 */
export async function POST(req: Request) {
  const signature = req.headers.get('stripe-signature');
  const raw = await req.text();

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripe = getStripe();
  if (!secret || !stripe) {
    logger.error('Stripe webhook: missing STRIPE_WEBHOOK_SECRET or STRIPE_SECRET_KEY');
    return NextResponse.json({ error: 'Webhook not configured.' }, { status: 500 });
  }
  if (!signature) return NextResponse.json({ error: 'Missing signature.' }, { status: 400 });

  let event: Stripe.Event;
  try {
    // The async variant uses Web Crypto, which is what Cloudflare Workers has.
    event = await stripe.webhooks.constructEventAsync(raw, signature, secret);
  } catch (err) {
    logger.warn('Stripe webhook: signature verification failed', { error: String(err) });
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  // A redelivered event was already applied; applying it again would, for
  // example, extend a pass twice.
  const occurredAt = new Date(event.created * 1000);
  if (!(await claimStripeEvent(event.id, event.type, occurredAt))) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await applySubscription(event.data.object, stripe, occurredAt);
        break;
      case 'customer.subscription.deleted':
        await endSubscription(event.data.object, occurredAt);
        break;
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        await applyCheckoutCompleted(event.data.object, stripe, occurredAt);
        break;
      default:
        break;
    }
  } catch (err) {
    logger.error('Stripe webhook: handler error', { event_type: event.type, event_id: event.id, error: String(err) });
    // Let Stripe's retry run the handler again.
    await releaseStripeEvent(event.id).catch(() => {});
    return NextResponse.json({ error: 'Handler error.' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
