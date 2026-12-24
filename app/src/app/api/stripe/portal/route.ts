import { NextResponse } from 'next/server';
import { optionalUser } from '@/modules/auth/guards';
import { findStripeIds } from '@/modules/billing/repo';
import { siteOrigin } from '@/modules/billing/stripe/env';
import { getStripe } from '@/modules/billing/stripe/server';
import { logger } from '@/shared/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Sends the signed-in customer to Stripe's billing portal, where they update a
 * card, download invoices and cancel. Needs a linked stripeCustomerId (set by
 * the checkout webhook); otherwise sends them to /pricing.
 *
 * The portal must be configured once in the Stripe dashboard
 * (Settings > Billing > Customer portal) before this works.
 */
export async function GET(req: Request) {
  const sessionUser = await optionalUser();
  if (!sessionUser) return NextResponse.redirect(new URL('/auth/signin', req.url));

  const stripe = getStripe();
  const ids = await findStripeIds(sessionUser.id);
  if (!stripe || !ids?.stripeCustomerId) return NextResponse.redirect(new URL('/pricing', req.url));

  try {
    const portal = await stripe.billingPortal.sessions.create({
      customer: ids.stripeCustomerId,
      return_url: `${siteOrigin()}/pricing`,
    });
    return NextResponse.redirect(portal.url);
  } catch (err) {
    logger.error('[stripe/portal] failed to create portal session', { error: String(err) });
    const dest = new URL('/pricing', req.url);
    dest.searchParams.set('portal', 'error');
    return NextResponse.redirect(dest);
  }
}
