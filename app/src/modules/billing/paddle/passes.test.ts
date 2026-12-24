import { describe, it, expect } from 'vitest';
import {
  amountFromPaddleTotal,
  compareToMonthly,
  expiryForPurchase,
  featuredPassKind,
  formatMajor,
  isPassVisible,
  isTeacherPlan,
  seriesEnd,
  studentCheckoutHref,
  studentCheckoutLabel,
  studentCheckoutSlug,
  visiblePasses,
  PASS_CATALOG,
  MONTH_PASS,
  type PassDef,
  featuredPassOffer,
  earlyBirdFor,
} from './passes';

const month = MONTH_PASS;
const mayJune = PASS_CATALOG.find((p) => p.kind === 'may_june') as PassDef;
const octNov = PASS_CATALOG.find((p) => p.kind === 'oct_nov') as PassDef;

function utc(y: number, m: number, d: number, hh = 12): Date {
  return new Date(Date.UTC(y, m, d, hh));
}

describe('session pass visibility (UTC months)', () => {
  it('shows May/June from September through May; gone in June–August', () => {
    expect(isPassVisible('may_june', utc(2026, 8, 1))).toBe(true); // Sep
    expect(isPassVisible('may_june', utc(2026, 11, 15))).toBe(true); // Dec
    expect(isPassVisible('may_june', utc(2027, 0, 10))).toBe(true); // Jan
    expect(isPassVisible('may_june', utc(2027, 4, 31))).toBe(true); // May
    expect(isPassVisible('may_june', utc(2027, 5, 1))).toBe(false); // Jun
    expect(isPassVisible('may_june', utc(2027, 6, 1))).toBe(false); // Jul
    expect(isPassVisible('may_june', utc(2027, 7, 31))).toBe(false); // Aug
  });

  it('shows Oct/Nov from June through November only', () => {
    expect(isPassVisible('oct_nov', utc(2026, 5, 1))).toBe(true); // Jun
    expect(isPassVisible('oct_nov', utc(2026, 10, 30))).toBe(true); // Nov
    expect(isPassVisible('oct_nov', utc(2026, 11, 1))).toBe(false); // Dec
    expect(isPassVisible('oct_nov', utc(2027, 4, 31))).toBe(false); // May
  });

  it('leads with May/June except while Oct/Nov is the series in progress', () => {
    expect(featuredPassKind(utc(2026, 9, 6))).toBe('may_june'); // October
    expect(featuredPassKind(utc(2026, 8, 15))).toBe('may_june'); // September, both on sale
    expect(featuredPassKind(utc(2027, 4, 1))).toBe('may_june');
    expect(featuredPassKind(utc(2026, 5, 1))).toBe('oct_nov'); // June
    expect(featuredPassKind(utc(2026, 7, 15))).toBe('oct_nov'); // August
    expect(studentCheckoutSlug(utc(2026, 9, 6))).toBe('student-may-june');
    expect(studentCheckoutSlug(utc(2026, 6, 1))).toBe('student-oct-nov');
    expect(studentCheckoutLabel(utc(2026, 9, 6))).toBe('Get the May/June pass');
    expect(studentCheckoutHref('learn_paywall', utc(2026, 9, 6))).toBe(
      '/pricing?view=student&checkout=student-may-june&from=learn_paywall',
    );
  });

  it('does not list the leftover 1-month one-time SKU', () => {
    expect(isPassVisible('month', utc(2026, 6, 1))).toBe(false);
    expect(visiblePasses(utc(2026, 8, 15)).map((p) => p.kind)).toEqual(['may_june', 'oct_nov']);
    expect(visiblePasses(utc(2027, 4, 1)).map((p) => p.kind)).toEqual(['may_june']);
    expect(visiblePasses(utc(2027, 5, 1)).map((p) => p.kind)).toEqual(['oct_nov']);
    expect(visiblePasses(utc(2027, 6, 1)).map((p) => p.kind)).toEqual(['oct_nov']);
  });
});

describe('featuredPassOffer', () => {
  it('prices the May/June pass with the exam date', () => {
    expect(featuredPassOffer(utc(2026, 9, 20))).toEqual({
      price: '$12.99',
      salePrice: '$9.09',
      was: '$20',
      perMonth: '$1.30',
      until: '30 June 2027',
      months: 10,
      discountPct: 33,
    });
  });

  it('uses the regional amounts and the regional monthly price for the comparison', () => {
    expect(featuredPassOffer(utc(2026, 11, 1), 'in')).toMatchObject({
      price: '₹699', salePrice: null, was: '₹990', perMonth: '₹69.90', discountPct: 29,
    });
    expect(featuredPassOffer(utc(2026, 11, 1), 'regional')).toMatchObject({ price: '$7.99', was: '$9.90', discountPct: 19 });
  });

  it('drops the sale price once the offer has ended', () => {
    expect(featuredPassOffer(utc(2026, 11, 1))?.salePrice).toBeNull();
    expect(featuredPassOffer(utc(2026, 11, 1))?.price).toBe('$12.99');
  });
});

describe('series end dates', () => {
  it('May/June bought in September expires 30 June the following year', () => {
    const end = seriesEnd('may_june', utc(2026, 8, 16));
    expect(end.toISOString()).toBe('2027-06-30T23:59:59.999Z');
  });

  it('May/June bought in April expires 30 June the same year', () => {
    const end = seriesEnd('may_june', utc(2027, 3, 2));
    expect(end.toISOString()).toBe('2027-06-30T23:59:59.999Z');
  });

  it('Oct/Nov bought in June expires 30 November the same year', () => {
    const end = seriesEnd('oct_nov', utc(2026, 5, 1));
    expect(end.toISOString()).toBe('2026-11-30T23:59:59.999Z');
  });
});

describe('expiryForPurchase', () => {
  it('prices session passes at 33% off the $2/mo window', () => {
    expect(month.listUsd).toBe(1.99);
    expect(mayJune.listUsd).toBe(12.99);
    expect(mayJune.wasUsd).toBe(20);
    expect(octNov.listUsd).toBe(7.99);
    expect(octNov.wasUsd).toBe(12);
  });

  it('stacks a 1-month pass onto remaining time', () => {
    const existing = utc(2026, 9, 1);
    const next = expiryForPurchase(month, { now: utc(2026, 8, 1), existingExpiresAt: existing });
    expect(next.toISOString()).toBe('2026-11-01T12:00:00.000Z');
  });

  it('does not shorten a later existing expiry when buying a soon-ending session', () => {
    const existing = utc(2027, 5, 30, 23);
    const next = expiryForPurchase(octNov, {
      now: utc(2026, 5, 15),
      existingExpiresAt: existing,
    });
    expect(next.getTime()).toBe(existing.getTime());
  });

  it('extends to the series end when that is later than remaining time', () => {
    const existing = utc(2026, 9, 1);
    const next = expiryForPurchase(mayJune, {
      now: utc(2026, 8, 16),
      existingExpiresAt: existing,
    });
    expect(next.toISOString()).toBe('2027-06-30T23:59:59.999Z');
  });
});

describe('regional session discount', () => {
  it('uses the prices on screen, not the catalog 33%', () => {
    expect(compareToMonthly({ monthlyAmount: 2, passAmount: 13, months: 10 })).toEqual({
      wasAmount: 20,
      discountPct: 35,
    });
    expect(compareToMonthly({ monthlyAmount: 2, passAmount: 8.99, months: 10 })).toEqual({
      wasAmount: 20,
      discountPct: 55,
    });
    expect(compareToMonthly({ monthlyAmount: 1.5, passAmount: 8.99, months: 10 })).toEqual({
      wasAmount: 15,
      discountPct: 40,
    });
    expect(compareToMonthly({ monthlyAmount: 2, passAmount: 8, months: 6 })).toEqual({
      wasAmount: 12,
      discountPct: 33,
    });
  });

  it('reads Paddle minor units and formats the strike price', () => {
    expect(amountFromPaddleTotal('899', 'USD')).toBe(8.99);
    expect(amountFromPaddleTotal('14900', 'INR')).toBe(149);
    expect(formatMajor(20, 'USD')).toBe('$20');
    expect(formatMajor(8.99, 'USD')).toBe('$8.99');
    expect(formatMajor(15, 'USD')).toBe('$15');
  });
});

describe('isTeacherPlan', () => {
  it('treats teacher subscriptions as ineligible for student passes', () => {
    expect(isTeacherPlan('STARTER')).toBe(true);
    expect(isTeacherPlan('PRO')).toBe(true);
    expect(isTeacherPlan('SCHOOL')).toBe(true);
    expect(isTeacherPlan('STUDENT')).toBe(false);
    expect(isTeacherPlan('FREE')).toBe(false);
  });
});

describe('May/June offer code', () => {
  it('applies to the May/June pass until the end of 30 Nov (UTC)', () => {
    expect(earlyBirdFor('may_june', utc(2026, 10, 9))?.code).toBe('NOVEMBER30');
    expect(earlyBirdFor('may_june', new Date(Date.UTC(2026, 10, 30, 23, 59, 0)))?.percent).toBe(30);
    expect(earlyBirdFor('may_june', utc(2026, 11, 1, 0))).toBeNull();
  });

  it('never applies to other passes', () => {
    expect(earlyBirdFor('oct_nov', utc(2026, 9, 25))).toBeNull();
    expect(earlyBirdFor('month', utc(2026, 9, 25))).toBeNull();
  });
});
