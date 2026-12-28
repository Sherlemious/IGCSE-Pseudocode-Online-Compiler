import { describe, expect, it } from 'vitest';
import {
  allCatalogPrices,
  passPriceKey,
  regionalPriceKey,
  PASS_PRICES_USD_CENTS,
  resolvePriceKey,
  tierPriceKey,
  TIER_PRICES_USD_CENTS,
} from './catalog';
import { stripeEnvForKey } from './env';
import { PASS_CATALOG } from '../paddle/passes';
import { TIER_TO_PLAN } from '../paddle/plan';
import { priceRegionFor, REGIONAL_STUDENT_PRICES } from '../ppp';

describe('price keys', () => {
  it('round-trips every tier and interval', () => {
    for (const slug of Object.keys(TIER_PRICES_USD_CENTS)) {
      for (const interval of ['month', 'year'] as const) {
        expect(resolvePriceKey(tierPriceKey(slug, interval))).toEqual({ type: 'tier', slug, interval, region: 'list' });
      }
    }
  });

  it('round-trips every pass', () => {
    for (const kind of Object.keys(PASS_PRICES_USD_CENTS) as Array<keyof typeof PASS_PRICES_USD_CENTS>) {
      const resolved = resolvePriceKey(passPriceKey(kind));
      expect(resolved?.type).toBe('pass');
      if (resolved?.type === 'pass') expect(resolved.pass.kind).toBe(kind);
    }
  });

  it.each([null, undefined, '', 'tier_unknown_month', 'tier_small_week', 'pass_forever', 'tier_small_month_in', 'pass_may_june_us', 'price_123', 'tier_small'])(
    'rejects %s',
    (key) => {
      expect(resolvePriceKey(key as string | null | undefined)).toBeNull();
    },
  );
});

describe('catalog', () => {
  it('only prices tiers the plan table can grant', () => {
    for (const slug of Object.keys(TIER_PRICES_USD_CENTS)) {
      expect(TIER_TO_PLAN[slug], slug).toBeDefined();
    }
  });

  it('prices every year at about ten months', () => {
    for (const [slug, p] of Object.entries(TIER_PRICES_USD_CENTS)) {
      // Teacher plans are exactly ten months. Student prices end in .99, so
      // the yearly one is rounded to the next .99 (19.99, not 19.90).
      const tolerance = slug === 'student' ? 10 : 0;
      expect(Math.abs(p.year - p.month * 10), slug).toBeLessThanOrEqual(tolerance);
    }
  });

  it('has unique lookup keys and whole-cent amounts', () => {
    const all = allCatalogPrices();
    expect(new Set(all.map((p) => p.key)).size).toBe(all.length);
    for (const p of all) expect(Number.isInteger(p.amount) && p.amount > 0, p.key).toBe(true);
  });

  it('shows the pass price that is charged', () => {
    for (const pass of PASS_CATALOG) expect(Math.round(pass.listUsd * 100), pass.kind).toBe(PASS_PRICES_USD_CENTS[pass.kind]);
  });

  it('keeps student prices under the teacher entry price', () => {
    expect(TIER_PRICES_USD_CENTS.student.month).toBeLessThan(TIER_PRICES_USD_CENTS.small.month);
  });
});

describe('regional prices', () => {
  it('sends each country to its region', () => {
    expect(priceRegionFor('IN')).toBe('in');
    expect(priceRegionFor('pk')).toBe('regional');
    for (const code of ['GB', 'MV', 'CN', 'HK', '', null, undefined]) expect(priceRegionFor(code)).toBe('list');
  });

  it('resolves every key it seeds back to the same product', () => {
    for (const p of allCatalogPrices()) {
      const r = resolvePriceKey(p.key);
      expect(r, p.key).not.toBeNull();
      expect(r!.type === 'tier' ? `tier_${r!.slug}` : `pass_${r!.pass.kind}`).toBe(p.product);
      expect(r!.region === 'in', p.key).toBe(p.currency === 'INR');
    }
  });

  it('never changes a teacher price', () => {
    expect(regionalPriceKey(tierPriceKey('small', 'year'), 'in')).toBe('tier_small_year');
    expect(regionalPriceKey(tierPriceKey('student', 'month'), 'in')).toBe('tier_student_month_in');
    expect(regionalPriceKey(passPriceKey('may_june'), 'regional')).toBe('pass_may_june_regional');
    expect(regionalPriceKey(passPriceKey('may_june'), 'list')).toBe('pass_may_june');
  });

  it('is cheaper than list, and a pass still beats paying monthly', () => {
    const { regional } = REGIONAL_STUDENT_PRICES;
    expect(regional.month).toBeLessThan(TIER_PRICES_USD_CENTS.student.month);
    expect(regional.passes.may_june).toBeLessThan(PASS_PRICES_USD_CENTS.may_june);
    for (const p of Object.values(REGIONAL_STUDENT_PRICES)) {
      expect(p.passes.may_june).toBeLessThan(p.month * 10);
      expect(p.passes.oct_nov).toBeLessThan(p.month * 6);
    }
  });
});

describe('stripeEnvForKey', () => {
  it('reads the environment from the key', () => {
    expect(stripeEnvForKey('sk_test_abc')).toBe('stripe_test');
    expect(stripeEnvForKey('sk_live_abc')).toBe('stripe_live');
    expect(stripeEnvForKey('rk_live_abc')).toBe('stripe_live');
  });

  it('refuses to guess', () => {
    expect(() => stripeEnvForKey('')).toThrow();
    expect(() => stripeEnvForKey(undefined)).toThrow();
    expect(() => stripeEnvForKey('pk_test_abc')).toThrow();
  });
});
