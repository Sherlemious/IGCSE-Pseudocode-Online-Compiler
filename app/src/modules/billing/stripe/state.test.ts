import { describe, expect, it } from 'vitest';
import { planUpdateFromStripe, scheduledCancelAt } from './state';

const mapped = { plan: 'STARTER' as const, tier: 'small' };
const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

describe('planUpdateFromStripe', () => {
  it('grants an active subscription', () => {
    expect(planUpdateFromStripe({ status: 'active' }, mapped)).toEqual({
      outcome: 'grant',
      plan: 'STARTER',
      planTier: 'small',
      planExpiresAt: null,
    });
  });

  it('grants a trial', () => {
    expect(planUpdateFromStripe({ status: 'trialing' }, mapped).outcome).toBe('grant');
  });

  it('keeps access while a renewal is being retried', () => {
    expect(planUpdateFromStripe({ status: 'past_due' }, mapped).outcome).toBe('grant');
  });

  it.each(['incomplete', 'incomplete_expired'])('ignores %s: the first payment never went through', (status) => {
    expect(planUpdateFromStripe({ status }, mapped).outcome).toBe('ignore');
  });

  it.each(['canceled', 'unpaid', 'paused'])('revokes %s', (status) => {
    expect(planUpdateFromStripe({ status }, mapped).outcome).toBe('revoke');
  });

  it('revokes when there is no status at all', () => {
    expect(planUpdateFromStripe({}, mapped).outcome).toBe('revoke');
  });

  it('reports an entitled subscription whose price we do not know', () => {
    expect(planUpdateFromStripe({ status: 'active' }, undefined).outcome).toBe('unmapped');
  });

  it('keeps access until the period ends when the customer cancels in the portal', () => {
    const end = unix('2027-02-01T00:00:00Z');
    const result = planUpdateFromStripe(
      { status: 'active', cancel_at_period_end: true, items: { data: [{ current_period_end: end }] } },
      mapped,
    );
    expect(result.outcome).toBe('scheduled_cancel');
    expect(result.planExpiresAt).toEqual(new Date('2027-02-01T00:00:00Z'));
  });

  it('uses an explicit cancel_at date over the period end', () => {
    const result = planUpdateFromStripe(
      { status: 'active', cancel_at: unix('2027-03-01T00:00:00Z'), current_period_end: unix('2027-02-01T00:00:00Z') },
      mapped,
    );
    expect(result.planExpiresAt).toEqual(new Date('2027-03-01T00:00:00Z'));
  });
});

describe('scheduledCancelAt', () => {
  it('is null for a subscription that is not ending', () => {
    expect(scheduledCancelAt({ status: 'active', cancel_at_period_end: false })).toBeNull();
  });

  it('reads the period end from the older API shape', () => {
    expect(scheduledCancelAt({ cancel_at_period_end: true, current_period_end: unix('2027-04-01T00:00:00Z') })).toEqual(
      new Date('2027-04-01T00:00:00Z'),
    );
  });

  it('is null when it is set to cancel but no date is known', () => {
    expect(scheduledCancelAt({ cancel_at_period_end: true })).toBeNull();
  });
});
