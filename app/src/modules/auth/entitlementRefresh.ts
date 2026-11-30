/** How long a signed-in tab may keep a cached plan before the next DB read. */
export const ENTITLEMENT_REFRESH_MS = 60 * 60 * 1000;

/**
 * After checkout, keep re-reading the plan. The webhook usually lands within
 * a few seconds, but a single refresh that runs first caches Free for the
 * whole hour above, so the header still says Free while paid lessons work.
 */
export const PAYMENT_REFRESH_MS = 90_000;

export interface EntitlementToken {
  refreshedAt?: number;
  awaitingPaymentUntil?: number;
  emailTrusted?: boolean;
}

export function markAwaitingPayment(session: unknown): boolean {
  return Boolean(
    session &&
      typeof session === 'object' &&
      'awaitingPayment' in session &&
      (session as { awaitingPayment?: unknown }).awaitingPayment === true,
  );
}

/** Whether this JWT callback should load plan, role and tier from the database. */
export function entitlementRefreshDue(
  token: EntitlementToken,
  trigger: string | undefined,
  now: number,
): boolean {
  if (trigger === 'update' || token.emailTrusted === undefined) return true;
  if (typeof token.awaitingPaymentUntil === 'number' && token.awaitingPaymentUntil > now) return true;
  const refreshedAt = typeof token.refreshedAt === 'number' ? token.refreshedAt : 0;
  return now - refreshedAt > ENTITLEMENT_REFRESH_MS;
}
