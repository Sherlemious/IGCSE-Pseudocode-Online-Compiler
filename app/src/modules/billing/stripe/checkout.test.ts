import { beforeEach, describe, expect, it, vi } from 'vitest';

const { create, ids } = vi.hoisted(() => ({
  create: vi.fn(),
  ids: { value: { stripeCustomerId: null as string | null, stripeSubscriptionId: null as string | null } },
}));
vi.mock('../paymentsPaused', () => ({ PAYMENTS_PAUSED: false }));
vi.mock('../repo', () => ({
  findStripeIds: vi.fn(async () => ids.value),
  findCheckoutContact: vi.fn(async (id: string) => ({ id, email: 'ada@example.com', name: 'Ada', role: 'STUDENT' })),
}));
vi.mock('@/modules/telemetry/serverCapture', () => ({ captureServerEvent: vi.fn() }));
vi.mock('./server', () => ({
  getStripe: () => ({
    prices: { list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({ data: lookup_keys.map((key) => ({ id: `price_${key}`, lookup_key: key })) }) },
    checkout: { sessions: { create } },
  }),
}));

import { captureServerEvent } from '@/modules/telemetry/serverCapture';
import { createPayForToken } from '../parentPay';
import { createCheckout } from './checkout';

const student = { id: 'u1', email: 'ada@example.com', role: 'STUDENT' };
const teacher = { id: 't1', email: 'tess@example.com', role: 'TEACHER' };
const sent = () => create.mock.calls.at(-1)![0];

beforeEach(() => {
  vi.clearAllMocks();
  process.env.STRIPE_SECRET_KEY = 'sk_test_unit';
  ids.value = { stripeCustomerId: null, stripeSubscriptionId: null };
  create.mockResolvedValue({ id: 'cs_1', url: 'https://checkout.stripe.com/x' });
});

describe('createCheckout', () => {
  it('starts a pass payment for a signed-in student and counts it', async () => {
    await expect(createCheckout(student, { priceKey: 'pass_may_june' })).resolves.toEqual({ url: 'https://checkout.stripe.com/x' });
    expect(sent()).toMatchObject({ mode: 'payment', customer_email: 'ada@example.com', metadata: { app_user_id: 'u1' } });
    expect(captureServerEvent).toHaveBeenCalledWith('u1', 'checkout_opened', expect.objectContaining({ sku_type: 'session_pass', source: null }));
  });

  it('refuses a second subscription but still sells a pass', async () => {
    ids.value = { stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' };
    await expect(createCheckout(student, { priceKey: 'tier_student_month' })).rejects.toMatchObject({ code: 'ALREADY_SUBSCRIBED' });
    await createCheckout(student, { priceKey: 'pass_may_june' });
    expect(sent()).toMatchObject({ customer: 'cus_1' });
    expect(sent().customer_email).toBeUndefined();
  });

  it('starts over with a new customer when the saved one is gone', async () => {
    ids.value = { stripeCustomerId: 'cus_gone', stripeSubscriptionId: null };
    create.mockRejectedValueOnce({ code: 'resource_missing', param: 'customer' });
    await createCheckout(student, { priceKey: 'pass_may_june' });
    expect(create).toHaveBeenCalledTimes(2);
    expect(sent().customer).toBeUndefined();
  });

  it('does not sell a pass to a teacher, unless they are a parent paying from a link', async () => {
    await expect(createCheckout(teacher, { priceKey: 'pass_may_june' })).rejects.toMatchObject({ code: 'PASS_FOR_STUDENTS' });
    const payFor = createPayForToken('kid1');
    await createCheckout(teacher, { priceKey: 'pass_may_june', payFor });
    expect(sent().metadata).toMatchObject({ pay_for: payFor });
    expect(sent().metadata.app_user_id).toBeUndefined();
    expect(sent().customer_email).toBeUndefined();
    expect(sent().success_url).toMatch(/\/pay\/.+\?paid=1$/);
    expect(captureServerEvent).toHaveBeenCalledWith('kid1', 'parent_checkout_opened', expect.anything());
  });

  it('asks a signed-out buyer to sign in unless they chose to pay as a guest', async () => {
    await expect(createCheckout(null, { priceKey: 'pass_may_june' })).rejects.toMatchObject({ status: 401 });
    await createCheckout(null, { priceKey: 'tier_small_year', guest: { role: 'TEACHER' } });
    expect(sent()).toMatchObject({ mode: 'subscription', metadata: { guest: 'true', intended_role: 'TEACHER' } });
    expect(sent().success_url).toMatch(/&guest=1$/);
    await createCheckout(null, { priceKey: 'pass_may_june', guest: { role: 'STUDENT', email: 'x@example.com' } });
    expect(sent().success_url).toMatch(/&guest=1&linked=1$/);
  });

  it("charges the price for the buyer's country, and only for students", async () => {
    const charged = async (priceKey: string, country: string | null, who = student) => {
      await createCheckout(who, { priceKey, country });
      return sent().line_items[0].price;
    };
    expect(await charged('pass_may_june', 'IN')).toBe('price_pass_may_june_in');
    expect(sent().metadata).toMatchObject({ price_key: 'pass_may_june', price_region: 'in' });
    expect(await charged('tier_student_month', 'PK')).toBe('price_tier_student_month_regional');
    expect(await charged('pass_may_june', 'GB')).toBe('price_pass_may_june');
    expect(await charged('pass_may_june', null)).toBe('price_pass_may_june');
    expect(await charged('tier_small_year', 'IN', teacher)).toBe('price_tier_small_year');
    expect(sent().metadata.price_region).toBeUndefined();
  });

  it('refuses a regional price the browser asks for by name', async () => {
    await expect(createCheckout(student, { priceKey: 'pass_may_june_in', country: 'GB' })).rejects.toMatchObject({ code: 'UNKNOWN_PRICE' });
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects unknown prices and forged parent links', async () => {
    await expect(createCheckout(student, { priceKey: 'price_123' })).rejects.toMatchObject({ code: 'UNKNOWN_PRICE' });
    await expect(createCheckout(null, { priceKey: 'pass_may_june', payFor: 'kid1.zzz.bad' })).rejects.toMatchObject({ code: 'PAY_LINK_INVALID' });
  });
});
