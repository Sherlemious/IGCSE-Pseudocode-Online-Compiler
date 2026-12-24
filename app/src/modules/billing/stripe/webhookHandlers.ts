import type Stripe from 'stripe';
import * as repo from '@/modules/billing/repo';
import { BAND_SLUGS, TIER_TO_PLAN } from '../paddle/plan';
import { expiryForPurchase, isTeacherPlan } from '../paddle/passes';
import { isOtherSubscription, isStaleEvent } from '../paddle/webhookEvents';
import { resolvePriceKey } from './catalog';
import { getStripeEnv } from './env';
import { planUpdateFromStripe } from './state';
import { hasActivePass } from '../activePass';
import { captureServerEvent } from '@/modules/telemetry/serverCapture';
import { revalidatePremiumAccess } from '@/modules/billing/entitlements';
import { sendClaimEmail } from '@/modules/auth/accountClaim';
import { verifyPayForToken } from '@/modules/billing/parentPay';
import { logger } from '@/shared/lib/logger';

/**
 * What each verified Stripe webhook event does to the app. The route
 * (app/api/stripe/webhook) checks the signature and de-duplicates events, then
 * dispatches here. Plan writes go through billing/repo.ts.
 *
 * Metadata we put on a Checkout Session / Subscription is set by our own
 * server, so unlike Paddle's browser-set custom data it can be trusted once the
 * event's signature has been verified.
 */

type Meta = Record<string, string> | null | undefined;

const customerIdOf = (c: string | Stripe.Customer | Stripe.DeletedCustomer | null): string | null =>
  !c ? null : typeof c === 'string' ? c : c.id;

export async function applySubscription(event: Stripe.Subscription, stripe: Stripe, occurredAt: Date) {
  // Events can arrive out of order and only carry whole seconds, so act on the
  // subscription as it is now, not as it was when the event was made.
  const sub = await stripe.subscriptions.retrieve(event.id);
  const customerId = customerIdOf(sub.customer);
  const { user, created } = await resolveOrCreateUser({
    stripe,
    customerId,
    metadata: sub.metadata,
    email: null,
  });
  if (!user) {
    logger.warn('Stripe webhook: no app user for subscription', { subscription_id: sub.id, customer_id: customerId });
    return;
  }
  // Ordering only means something within one subscription: a new purchase's
  // events may legitimately arrive after the old subscription's cancellation.
  if (user.stripeSubscriptionId === sub.id && isStaleEvent(occurredAt, user.planUpdatedAt)) {
    logger.warn('Stripe webhook: skipped out-of-date subscription event', {
      user_id: user.id,
      subscription_id: sub.id,
      status: sub.status,
    });
    return;
  }

  const price = sub.items.data[0]?.price;
  const resolved = resolvePriceKey(price?.lookup_key);
  const slug = resolved?.type === 'tier' ? resolved.slug : null;
  const mapped = slug ? TIER_TO_PLAN[slug] : undefined;
  const update = planUpdateFromStripe(sub, mapped);
  const env = getStripeEnv();

  if (update.outcome === 'ignore') return;

  if (update.outcome === 'revoke') {
    // Only the subscription that granted the plan can take it away.
    if (user.stripeSubscriptionId !== sub.id) {
      logger.warn('Stripe webhook: ignored revoke of a subscription the user no longer uses', {
        user_id: user.id,
        subscription_id: sub.id,
        status: sub.status,
      });
      return;
    }
    const ended = sub.status === 'canceled';
    if (hasActivePass(user)) {
      if (ended) await repo.clearStripeSubscription(user.id);
      return;
    }
    await setPlan(user.id, {
      occurredAt,
      plan: 'FREE',
      planTier: null,
      // Kept while unpaid or paused, so they can still fix it in the portal.
      stripeSubscriptionId: ended ? null : sub.id,
      stripeCustomerId: customerId,
    });
    await captureServerEvent(user.id, 'subscription_plan_revoked', {
      reason: sub.status,
      billing_env: env,
      subscription_id: sub.id,
      $set: { plan: 'FREE' },
      $unset: ['plan_tier'],
    });
    return;
  }

  if (update.outcome === 'unmapped') {
    logger.warn('Stripe webhook: unmapped price on subscription', {
      lookup_key: price?.lookup_key ?? null,
      subscription_id: sub.id,
    });
    await repo.linkStripeIds(user.id, { subscriptionId: sub.id, customerId: customerId ?? undefined });
    return;
  }

  // A running pass outlasts a monthly student subscription: keep its end date.
  if (update.plan === 'STUDENT' && hasActivePass(user)) {
    await repo.linkStripeIds(user.id, { subscriptionId: sub.id, customerId: customerId ?? undefined });
    return;
  }

  await setPlan(user.id, {
    occurredAt,
    plan: update.plan,
    planTier: update.planTier,
    planExpiresAt: update.planExpiresAt,
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    // New band SKUs drop grandfathered unlimited/3×30 limits. Renewals of the
    // existing Starter/Pro prices omit this so `legacyCapacity` stays put.
    ...(BAND_SLUGS.has(update.planTier) ? { legacyCapacity: false } : {}),
  });
  if (update.outcome === 'scheduled_cancel' && update.planExpiresAt) {
    await captureServerEvent(user.id, 'subscription_cancel_scheduled', {
      plan: update.plan,
      plan_tier: update.planTier,
      lookup_key: price?.lookup_key ?? null,
      billing_env: env,
      subscription_id: sub.id,
      status: sub.status,
      effective_at: update.planExpiresAt.toISOString(),
    });
    return;
  }
  if (created && user.email) await sendClaimEmail(user.email, planLabel(update.plan));
  await captureServerEvent(user.id, 'subscription_plan_granted', {
    plan: update.plan,
    plan_tier: update.planTier,
    lookup_key: price?.lookup_key ?? null,
    billing_env: env,
    subscription_id: sub.id,
    status: sub.status,
    $set: { plan: update.plan, plan_tier: update.planTier },
  });
}

/** `customer.subscription.deleted`: the subscription has ended. */
export async function endSubscription(sub: Stripe.Subscription, occurredAt: Date) {
  const customerId = customerIdOf(sub.customer);
  const user =
    (await repo.findBillingUserByStripeSubscription(sub.id)) ??
    (customerId ? await repo.findBillingUserByStripeCustomer(customerId) : null);
  if (!user) {
    logger.warn('Stripe webhook: no app user to downgrade', { subscription_id: sub.id });
    return;
  }
  // The customer fallback also matches a user who has since moved to a new
  // subscription: ending the old one must not take away the new plan.
  if (isOtherSubscription(user.stripeSubscriptionId, sub.id)) {
    logger.warn('Stripe webhook: ignored end of a subscription the user no longer uses', {
      user_id: user.id,
      subscription_id: sub.id,
    });
    return;
  }
  if (user.stripeSubscriptionId !== sub.id) return; // never granted this user anything
  if (hasActivePass(user) || isStaleEvent(occurredAt, user.planUpdatedAt)) {
    await repo.clearStripeSubscription(user.id);
    return;
  }
  await setPlan(user.id, {
    occurredAt,
    plan: 'FREE',
    planTier: null,
    stripeSubscriptionId: null,
    stripeCustomerId: customerId,
    legacyCapacity: false,
  });
  await captureServerEvent(user.id, 'subscription_plan_revoked', {
    reason: sub.status,
    billing_env: getStripeEnv(),
    subscription_id: sub.id,
    $set: { plan: 'FREE' },
    $unset: ['plan_tier'],
  });
}

/**
 * A Checkout Session finished. A subscription is granted by its own
 * `customer.subscription.*` events, so here it is only counted. A one-time
 * session pass is granted here. Student-only: ignored for teacher accounts.
 */
export async function applyCheckoutCompleted(session: Stripe.Checkout.Session, stripe: Stripe, occurredAt: Date) {
  const customerId = customerIdOf(session.customer);
  const meta = session.metadata as Meta;
  const payForId = verifyPayForToken(meta?.pay_for);

  if (session.mode === 'subscription') {
    const userId = meta?.app_user_id || session.client_reference_id;
    await captureServerEvent(userId || session.id, 'checkout_completed', {
      billing_env: getStripeEnv(),
      session_id: session.id,
      mode: 'subscription',
      tier: meta?.tier_slug ?? null,
      currency: session.currency ?? null,
      total: session.amount_total ?? null,
    });
    return;
  }

  // `no_payment_required` is a 100%-off code. `unpaid` is a delayed method:
  // `checkout.session.async_payment_succeeded` follows once it clears.
  if (session.mode !== 'payment' || session.payment_status === 'unpaid') return;
  const pass = resolvePriceKey(meta?.price_key);
  if (!pass || pass.type !== 'pass') return;

  // Paid from a parent link: the signed token names the student, whatever
  // email the payer used. The payer's Stripe customer is not linked to the
  // student (a parent may pay for two children).
  const { user, created } = payForId
    ? { user: await repo.findBillingUserById(payForId), created: false }
    : await resolveOrCreateUser({
        stripe,
        customerId,
        metadata: meta,
        email: session.customer_details?.email ?? session.customer_email ?? null,
        clientReferenceId: session.client_reference_id,
      });
  if (!user) {
    logger.warn('Stripe webhook: no app user for pass purchase', { session_id: session.id, customer_id: customerId });
    return;
  }
  if (user.role === 'TEACHER' || isTeacherPlan(user.plan)) {
    logger.warn('Stripe webhook: ignored student pass for a teacher', {
      user_id: user.id,
      role: user.role,
      plan: user.plan,
    });
    return;
  }

  await setPlan(user.id, {
    occurredAt,
    plan: 'STUDENT',
    planTier: pass.pass.tier,
    planExpiresAt: expiryForPurchase(pass.pass, { now: new Date(), existingExpiresAt: user.planExpiresAt }),
    stripeCustomerId: payForId ? null : customerId,
  });
  if (created && user.email) await sendClaimEmail(user.email, `${pass.pass.label} pass`);
  await captureServerEvent(user.id, 'student_pass_granted', {
    pass_kind: pass.pass.kind,
    plan_tier: pass.pass.tier,
    billing_env: getStripeEnv(),
    session_id: session.id,
    paid_by: payForId ? 'parent_link' : 'self',
    $set: { plan: 'STUDENT', plan_tier: pass.pass.tier },
  });
}

/**
 * Who this verified event belongs to, in order: an already-linked Stripe
 * customer, the user id our server put in the metadata, the payer's email. A
 * buyer who chose "pay without an account" (`guest: 'true'`) and has no account
 * on that email gets one, so the plan always lands on a user.
 */
async function resolveOrCreateUser(input: {
  stripe: Stripe;
  customerId: string | null;
  metadata: Meta;
  email: string | null;
  clientReferenceId?: string | null;
}) {
  if (input.customerId) {
    const byCustomer = await repo.findBillingUserByStripeCustomer(input.customerId);
    if (byCustomer) return { user: byCustomer, created: false };
  }
  const appUserId = input.metadata?.app_user_id || input.clientReferenceId || null;
  if (appUserId) {
    const byId = await repo.findBillingUserById(appUserId);
    if (byId) return { user: byId, created: false };
  }

  const payer = await lookupPayer(input.stripe, input.customerId, input.email);
  if (payer.email) {
    const byEmail = await repo.findBillingUserByEmail(payer.email);
    if (byEmail) return { user: byEmail, created: false };
  }
  if (input.metadata?.guest !== 'true' || !payer.email) return { user: null, created: false };

  const role = input.metadata?.intended_role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const result = await repo.createBillingUserForPayer({ email: payer.email, name: payer.name, role });
  if (result.created) {
    await captureServerEvent(result.user.id, 'account_created_from_checkout', {
      role,
      billing_env: getStripeEnv(),
      email: payer.email,
      $set: { email: payer.email, role, ...(payer.name ? { name: payer.name } : {}) },
    });
  }
  return result;
}

async function lookupPayer(
  stripe: Stripe,
  customerId: string | null,
  fallbackEmail: string | null,
): Promise<{ email: string | null; name: string | null }> {
  let email = fallbackEmail?.trim().toLowerCase() || null;
  let name: string | null = null;
  if (customerId) {
    try {
      const customer = await stripe.customers.retrieve(customerId);
      if (!customer.deleted) {
        email = customer.email?.trim().toLowerCase() || email;
        name = customer.name?.trim().slice(0, 60) || null;
      }
    } catch (err) {
      logger.error('Stripe webhook: customer lookup failed', { error: String(err) });
    }
  }
  return { email, name };
}

function planLabel(plan: string): string {
  return plan === 'STUDENT' ? 'Student plan' : `${plan.charAt(0)}${plan.slice(1).toLowerCase()} plan`;
}

async function setPlan(userId: string, opts: Parameters<typeof repo.setPlan>[1]) {
  await repo.setPlan(userId, opts);
  revalidatePremiumAccess(userId);
}
