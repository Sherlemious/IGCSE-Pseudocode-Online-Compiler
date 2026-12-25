import { beforeEach, describe, expect, it, vi } from 'vitest';

const list = vi.hoisted(() => vi.fn());
vi.mock('./server', () => ({ getStripe: () => ({ prices: { list } }) }));

const load = async () => (await import('./region')).chargedRegion;
const having = (keep: (key: string) => boolean) =>
  list.mockImplementation(async ({ lookup_keys }: { lookup_keys: string[] }) => ({
    data: lookup_keys.filter(keep).map((lookup_key) => ({ lookup_key })),
  }));

beforeEach(() => {
  vi.resetModules();
  list.mockReset();
});

describe('chargedRegion', () => {
  it('charges list price until every price of the region is in Stripe, then switches by itself', async () => {
    const chargedRegion = await load();
    having(() => false);
    expect(await chargedRegion('IN')).toBe('list');
    having((key) => key !== 'pass_may_june_in');
    expect(await chargedRegion('IN')).toBe('list');
    having(() => true);
    expect(await chargedRegion('IN')).toBe('in');
    expect(list.mock.lastCall![0].lookup_keys.sort()).toEqual([
      'pass_may_june_in', 'pass_month_in', 'pass_oct_nov_in', 'tier_student_month_in', 'tier_student_year_in',
    ]);
    await chargedRegion('IN');
    expect(list).toHaveBeenCalledTimes(3); // a yes is remembered
    expect(await chargedRegion('PK')).toBe('regional');
  });

  it('does not ask Stripe about list-price countries', async () => {
    const chargedRegion = await load();
    expect(await chargedRegion('GB')).toBe('list');
    expect(await chargedRegion(null)).toBe('list');
    expect(list).not.toHaveBeenCalled();
  });

  it('does not guess the list price when Stripe fails', async () => {
    const chargedRegion = await load();
    list.mockRejectedValue(new Error('down'));
    await expect(chargedRegion('IN')).rejects.toThrow('down');
  });
});
