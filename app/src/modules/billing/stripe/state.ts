import type { Plan } from '@prisma/client';

/**
 * Turns a Stripe subscription into a plan decision. Pure, so it is unit-tested
 * without a network. Mirrors `paddle/subscriptionState.ts`.
 *
 * `past_due` keeps access: Stripe retries the card for days (Smart Retries)
 * and ends the subscription itself, as `canceled` or `unpaid`, if it never
 * works. Paddle revoked on `past_due`; cutting a student off on the first
 * failed renewal is harsher than needed.
 */
const ENTITLED_STATUSES = new Set(['active', 'trialing', 'past_due']);

/**
 * The first payment has not gone through (a bank check is pending, or it
 * failed). Nothing was granted, so there is nothing to take away: the user may
 * be on a pass or an older plan.
 */
const NEVER_STARTED_STATUSES = new Set(['incomplete', 'incomplete_expired']);

/** The slice of `Stripe.Subscription` we read. */
export interface StripeSubscriptionLike {
  status?: string;
  cancel_at_period_end?: boolean | null;
  /** Unix seconds; set when the subscription is scheduled to end. */
  cancel_at?: number | null;
  /** Older API versions. Newer ones put the period on each item. */
  current_period_end?: number | null;
  items?: { data?: Array<{ current_period_end?: number | null }> } | null;
}

function fromUnix(seconds: number | null | undefined): Date | null {
  if (!seconds || !Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000);
}

/** When access should end for a subscription that is set to cancel; null if it is not. */
export function scheduledCancelAt(sub: StripeSubscriptionLike): Date | null {
  const explicit = fromUnix(sub.cancel_at);
  if (explicit) return explicit;
  if (!sub.cancel_at_period_end) return null;
  return fromUnix(sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end);
}

export type StripePlanOutcome =
  | { outcome: 'ignore'; plan: null; planTier: null; planExpiresAt: null }
  | { outcome: 'revoke'; plan: 'FREE'; planTier: null; planExpiresAt: null }
  | { outcome: 'unmapped'; plan: null; planTier: null; planExpiresAt: null }
  | { outcome: 'grant' | 'scheduled_cancel'; plan: Plan; planTier: string; planExpiresAt: Date | null };

export function planUpdateFromStripe(
  sub: StripeSubscriptionLike,
  mapped: { plan: Plan; tier: string } | undefined,
): StripePlanOutcome {
  if (sub.status && NEVER_STARTED_STATUSES.has(sub.status)) {
    return { outcome: 'ignore', plan: null, planTier: null, planExpiresAt: null };
  }
  if (!sub.status || !ENTITLED_STATUSES.has(sub.status)) {
    return { outcome: 'revoke', plan: 'FREE', planTier: null, planExpiresAt: null };
  }
  if (!mapped) return { outcome: 'unmapped', plan: null, planTier: null, planExpiresAt: null };
  const cancelAt = scheduledCancelAt(sub);
  if (cancelAt) {
    return { outcome: 'scheduled_cancel', plan: mapped.plan, planTier: mapped.tier, planExpiresAt: cancelAt };
  }
  return { outcome: 'grant', plan: mapped.plan, planTier: mapped.tier, planExpiresAt: null };
}
