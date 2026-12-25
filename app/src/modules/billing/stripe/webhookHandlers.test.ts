import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';

vi.mock('@/modules/billing/repo', () => ({
  findBillingUserByStripeCustomer: vi.fn(async () => null),
  findBillingUserByStripeSubscription: vi.fn(async () => null),
  findBillingUserById: vi.fn(async () => null),
  findBillingUserByEmail: vi.fn(async () => null),
  createBillingUserForPayer: vi.fn(),
  linkStripeIds: vi.fn(),
  clearStripeSubscription: vi.fn(),
  setPlan: vi.fn(),
}));
vi.mock('@/modules/auth/accountClaim', () => ({ sendClaimEmail: vi.fn() }));
vi.mock('@/modules/telemetry/serverCapture', () => ({ captureServerEvent: vi.fn() }));
vi.mock('@/modules/billing/entitlements', () => ({ revalidatePremiumAccess: vi.fn() }));

import * as repo from '@/modules/billing/repo';
import type { BillingUser } from '@/modules/billing/repo';
import { sendClaimEmail } from '@/modules/auth/accountClaim';
import { createPayForToken } from '@/modules/billing/parentPay';
import { applyCheckoutCompleted, applySubscription, endSubscription } from './webhookHandlers';

const NOW = new Date('2026-12-24T12:00:00Z');
const NEXT_YEAR = new Date(Date.now() + 200 * 86_400_000);

const user = (over: Partial<BillingUser> = {}): BillingUser => ({
  id: 'u1',
  email: 'ada@example.com',
  role: 'STUDENT',
  plan: 'FREE',
  planTier: null,
  planExpiresAt: null,
  planUpdatedAt: null,
  paddleSubscriptionId: null,
  paddleCustomerId: null,
  stripeSubscriptionId: null,
  stripeCustomerId: null,
  ...over,
});
const onPass = { plan: 'STUDENT' as const, planTier: 'student-may-june', planExpiresAt: NEXT_YEAR };

const sub = (status: string, key = 'tier_small_month', id = 'sub_1') =>
  ({
    id,
    status,
    customer: 'cus_1',
    metadata: { app_user_id: 'u1' },
    items: { data: [{ price: { lookup_key: key } }] },
  }) as unknown as Stripe.Subscription;

const session = (over: object = {}) =>
  ({
    id: 'cs_1',
    mode: 'payment',
    payment_status: 'paid',
    customer: 'cus_1',
    metadata: { price_key: 'pass_may_june', app_user_id: 'u1' },
    customer_details: { email: 'ada@example.com' },
    ...over,
  }) as unknown as Stripe.Checkout.Session;

const stripeWith = (current?: Stripe.Subscription) =>
  ({
    subscriptions: { retrieve: vi.fn(async () => current) },
    customers: { retrieve: vi.fn(async () => ({ email: 'New.Buyer@Example.com', name: 'New Buyer' })) },
  }) as unknown as Stripe;

const apply = (s: Stripe.Subscription) => applySubscription(s, stripeWith(s), NOW);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.STRIPE_SECRET_KEY = 'sk_test_unit';
  vi.mocked(repo.findBillingUserByStripeCustomer).mockResolvedValue(null);
  vi.mocked(repo.findBillingUserById).mockResolvedValue(user());
});

describe('applySubscription', () => {
  it('grants the plan and links the Stripe ids', async () => {
    await apply(sub('active'));
    expect(repo.setPlan).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ plan: 'STARTER', planTier: 'small', stripeSubscriptionId: 'sub_1', stripeCustomerId: 'cus_1' }),
    );
  });

  it('grants the Student plan for a regional price', async () => {
    await apply(sub('active', 'tier_student_month_in'));
    expect(repo.setPlan).toHaveBeenCalledWith('u1', expect.objectContaining({ plan: 'STUDENT', planTier: 'student' }));
  });

  it('acts on the subscription as it is now, not as the event describes it', async () => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user({ plan: 'STARTER', stripeSubscriptionId: 'sub_1' }));
    await applySubscription(sub('active'), stripeWith(sub('canceled')), NOW);
    expect(repo.setPlan).toHaveBeenCalledWith('u1', expect.objectContaining({ plan: 'FREE', stripeSubscriptionId: null }));
  });

  it.each(['incomplete', 'incomplete_expired'])('leaves an existing plan alone when a first payment is %s', async (status) => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user(onPass));
    await apply(sub(status));
    expect(repo.setPlan).not.toHaveBeenCalled();
  });

  it('never revokes for a subscription that did not grant the plan', async () => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user({ plan: 'STARTER', paddleSubscriptionId: 'sub_paddle' }));
    await apply(sub('canceled'));
    expect(repo.setPlan).not.toHaveBeenCalled();
  });

  it('keeps the subscription id while unpaid, so the portal still opens', async () => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user({ plan: 'STARTER', stripeSubscriptionId: 'sub_1' }));
    await apply(sub('unpaid'));
    expect(repo.setPlan).toHaveBeenCalledWith('u1', expect.objectContaining({ plan: 'FREE', stripeSubscriptionId: 'sub_1' }));
  });

  it('keeps the end date of a running pass when a student subscription renews', async () => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user({ ...onPass, stripeSubscriptionId: 'sub_1' }));
    await apply(sub('active', 'tier_student_month'));
    expect(repo.setPlan).not.toHaveBeenCalled();
    expect(repo.linkStripeIds).toHaveBeenCalled();
  });
});

describe('endSubscription', () => {
  it('drops the user to free and clears the subscription', async () => {
    vi.mocked(repo.findBillingUserByStripeSubscription).mockResolvedValueOnce(user({ plan: 'STARTER', stripeSubscriptionId: 'sub_1' }));
    await endSubscription(sub('canceled'), NOW);
    expect(repo.setPlan).toHaveBeenCalledWith('u1', expect.objectContaining({ plan: 'FREE', stripeSubscriptionId: null }));
  });

  it('keeps a pass bought while subscribed', async () => {
    vi.mocked(repo.findBillingUserByStripeSubscription).mockResolvedValueOnce(user({ ...onPass, stripeSubscriptionId: 'sub_1' }));
    await endSubscription(sub('canceled'), NOW);
    expect(repo.setPlan).not.toHaveBeenCalled();
    expect(repo.clearStripeSubscription).toHaveBeenCalledWith('u1');
  });

  it('ignores the end of a subscription the user already replaced', async () => {
    vi.mocked(repo.findBillingUserByStripeCustomer).mockResolvedValue(user({ plan: 'PRO', stripeSubscriptionId: 'sub_new' }));
    await endSubscription(sub('canceled'), NOW);
    expect(repo.setPlan).not.toHaveBeenCalled();
  });
});

describe('applyCheckoutCompleted', () => {
  it.each(['paid', 'no_payment_required'])('grants a pass when the session is %s', async (payment_status) => {
    await applyCheckoutCompleted(session({ payment_status }), stripeWith(), NOW);
    expect(repo.setPlan).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ plan: 'STUDENT', planTier: 'student-may-june', planExpiresAt: expect.any(Date) }),
    );
  });

  it('waits for a delayed payment', async () => {
    await applyCheckoutCompleted(session({ payment_status: 'unpaid' }), stripeWith(), NOW);
    expect(repo.setPlan).not.toHaveBeenCalled();
  });

  it('does not sell a student pass to a teacher', async () => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user({ role: 'TEACHER' }));
    await applyCheckoutCompleted(session(), stripeWith(), NOW);
    expect(repo.setPlan).not.toHaveBeenCalled();
  });

  it("puts a parent's payment on the student without linking the parent's customer", async () => {
    vi.mocked(repo.findBillingUserById).mockResolvedValue(user({ id: 'kid1' }));
    const metadata = { price_key: 'pass_may_june', pay_for: createPayForToken('kid1') };
    await applyCheckoutCompleted(session({ metadata }), stripeWith(), NOW);
    expect(repo.findBillingUserByStripeCustomer).not.toHaveBeenCalled();
    expect(repo.setPlan).toHaveBeenCalledWith('kid1', expect.objectContaining({ plan: 'STUDENT', stripeCustomerId: null }));
  });

  it('makes an account for a guest and emails a link to claim it', async () => {
    vi.mocked(repo.createBillingUserForPayer).mockResolvedValue({ user: user({ id: 'new', email: 'new.buyer@example.com' }), created: true });
    const metadata = { price_key: 'pass_may_june', guest: 'true', intended_role: 'STUDENT' };
    await applyCheckoutCompleted(session({ metadata }), stripeWith(), NOW);
    expect(repo.createBillingUserForPayer).toHaveBeenCalledWith({ email: 'new.buyer@example.com', name: 'New Buyer', role: 'STUDENT' });
    expect(repo.setPlan).toHaveBeenCalledWith('new', expect.anything());
    expect(sendClaimEmail).toHaveBeenCalledTimes(1);
  });

  it('leaves the plan to the subscription events for a subscription checkout', async () => {
    await applyCheckoutCompleted(session({ mode: 'subscription' }), stripeWith(), NOW);
    expect(repo.setPlan).not.toHaveBeenCalled();
  });
});
