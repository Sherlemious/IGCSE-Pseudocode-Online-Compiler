import { describe, expect, it } from 'vitest';
import { addMistake, parseMistakeLog, type MistakeLog } from '@/modules/interpreter/mistakeLog';
import { addDays, afterReview, parseReviews, pickReview } from './schedule';

const REVIEWABLE = new Set(['missing_endif', 'declare_syntax']);
const log = (...made: [string, string][]): MistakeLog => made.reduce((l, [id, day]) => addMistake(l, id, day), {} as MistakeLog);
const pick = (l: MistakeLog, today: string, reviews = {}) => pickReview(l, reviews, REVIEWABLE, today);

describe('pickReview', () => {
  it('waits for a second time and for a later day', () => {
    expect(pick(log(['missing_endif', '2027-01-10']), '2027-01-11')).toBeNull();
    const twice = log(['missing_endif', '2027-01-10'], ['missing_endif', '2027-01-10']);
    expect(pick(twice, '2027-01-10')).toBeNull();
    expect(pick(twice, '2027-01-11')).toBe('missing_endif');
  });

  it('prefers the mistake made on more days over the one made more often', () => {
    const l = log(
      ['declare_syntax', '2027-01-10'],
      ['declare_syntax', '2027-01-10'],
      ['declare_syntax', '2027-01-10'],
      ['missing_endif', '2027-01-09'],
      ['missing_endif', '2027-01-10'],
    );
    expect(pick(l, '2027-01-12')).toBe('missing_endif');
  });

  it('skips a mistake that has no exercise', () => {
    expect(pick(log(['mismatched_input', '2027-01-09'], ['mismatched_input', '2027-01-10']), '2027-01-12')).toBeNull();
  });
});

describe('the gaps between reviews', () => {
  const l = log(['missing_endif', '2027-01-09'], ['missing_endif', '2027-01-10']);
  const m = l.missing_endif;

  it('asks again after 3 and 10 days, then stops', () => {
    const one = afterReview(undefined, m, 'right', '2027-01-11');
    expect(pick(l, '2027-01-13', { missing_endif: one })).toBeNull();
    expect(pick(l, '2027-01-14', { missing_endif: one })).toBe('missing_endif');
    const two = afterReview(one, m, 'right', '2027-01-14');
    expect(two.due).toBe('2027-01-24');
    const three = afterReview(two, m, 'right', '2027-01-24');
    expect(pick(l, '2027-06-01', { missing_endif: three })).toBeNull();
  });

  it('starts over when the mistake comes back', () => {
    const three = { right: 3, round: 3, due: '2027-02-03', on: '2027-01-24' };
    const again = addMistake(l, 'missing_endif', '2027-02-01');
    expect(pick(again, '2027-02-02', { missing_endif: three })).toBe('missing_endif');
    expect(afterReview(three, again.missing_endif, 'right', '2027-02-02').right).toBe(1);
  });

  it('leaves a dismissed one alone for a few days', () => {
    const later = afterReview(undefined, m, 'later', '2027-01-11');
    expect(later.right).toBe(0);
    expect(pick(l, '2027-01-12', { missing_endif: later })).toBeNull();
    expect(pick(l, '2027-01-14', { missing_endif: later })).toBe('missing_endif');
  });
});

it('counts days across a month end', () => {
  expect(addDays('2027-01-30', 3)).toBe('2027-02-02');
});

it('ignores broken storage', () => {
  expect(parseMistakeLog('{')).toEqual({});
  expect(parseMistakeLog('{"a":{"count":"x"},"b":null}')).toEqual({});
  expect(parseReviews('[1]')).toEqual({});
});
