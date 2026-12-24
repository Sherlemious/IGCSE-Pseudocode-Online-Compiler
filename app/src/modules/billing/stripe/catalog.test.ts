import { describe, expect, it } from 'vitest';
import {
  allCatalogPrices,
  passPriceKey,
  PASS_PRICES_USD_CENTS,
  resolvePriceKey,
  tierPriceKey,
  TIER_PRICES_USD_CENTS,
} from './catalog';
import { stripeEnvForKey } from './env';
import { TIER_TO_PLAN } from '../paddle/plan';

describe('price keys', () => {
  it('round-trips every tier and interval', () => {
    for (const slug of Object.keys(TIER_PRICES_USD_CENTS)) {
      for (const interval of ['month', 'year'] as const) {
        expect(resolvePriceKey(tierPriceKey(slug, interval))).toEqual({ type: 'tier', slug, interval });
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

  it.each([null, undefined, '', 'tier_unknown_month', 'tier_small_week', 'pass_forever', 'price_123', 'tier_small'])(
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
    for (const p of all) expect(Number.isInteger(p.cents) && p.cents > 0, p.key).toBe(true);
  });

  it('keeps student prices under the teacher entry price', () => {
    expect(TIER_PRICES_USD_CENTS.student.month).toBeLessThan(TIER_PRICES_USD_CENTS.small.month);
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
