import { describe, expect, it } from 'vitest';
import { ENTITLEMENT_REFRESH_MS, PAYMENT_REFRESH_MS, entitlementRefreshDue, markAwaitingPayment } from './entitlementRefresh';

describe('entitlementRefreshDue', () => {
  const now = 1_700_000_000_000;

  it('re-reads on an explicit session update', () => {
    expect(entitlementRefreshDue({ refreshedAt: now, emailTrusted: true }, 'update', now)).toBe(true);
  });

  it('keeps a fresh token cached', () => {
    expect(entitlementRefreshDue({ refreshedAt: now - 60_000, emailTrusted: true }, undefined, now)).toBe(false);
  });

  it('re-reads once the hour is up', () => {
    expect(
      entitlementRefreshDue({ refreshedAt: now - ENTITLEMENT_REFRESH_MS - 1, emailTrusted: true }, undefined, now),
    ).toBe(true);
  });

  it('re-reads during the post-checkout window even when the token was just refreshed', () => {
    expect(
      entitlementRefreshDue(
        { refreshedAt: now, emailTrusted: true, awaitingPaymentUntil: now + PAYMENT_REFRESH_MS },
        undefined,
        now,
      ),
    ).toBe(true);
  });

  it('stops the post-checkout window once it has passed', () => {
    expect(
      entitlementRefreshDue({ refreshedAt: now, emailTrusted: true, awaitingPaymentUntil: now - 1 }, undefined, now),
    ).toBe(false);
  });

  it('re-reads a token issued before emailTrusted existed', () => {
    expect(entitlementRefreshDue({ refreshedAt: now }, undefined, now)).toBe(true);
  });
});

describe('markAwaitingPayment', () => {
  it('accepts only the checkout refresh payload', () => {
    expect(markAwaitingPayment({ awaitingPayment: true })).toBe(true);
    expect(markAwaitingPayment({})).toBe(false);
    expect(markAwaitingPayment(null)).toBe(false);
    expect(markAwaitingPayment({ awaitingPayment: 'yes' })).toBe(false);
  });
});
