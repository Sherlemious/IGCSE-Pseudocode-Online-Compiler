import { describe, expect, it } from 'vitest';
import { clockLabel, EXAM_MINUTES, parseExamSession } from './examMode';

describe('exam mode', () => {
  it('gives 15 marks their share of the paper', () => {
    expect(EXAM_MINUTES).toBe(21);
  });

  it('counts down, then up', () => {
    expect(clockLabel(0, 0)).toEqual({ text: '21:00 left', over: false });
    expect(clockLabel(0, 65_000)).toEqual({ text: '19:55 left', over: false });
    expect(clockLabel(0, 21 * 60_000)).toEqual({ text: '0:00 left', over: false });
    expect(clockLabel(0, 22 * 60_000 + 5_000)).toEqual({ text: '1:05 over', over: true });
  });

  it('ignores a clock set back and broken storage', () => {
    expect(clockLabel(10_000, 0).text).toBe('21:00 left');
    expect(parseExamSession('{')).toBeNull();
    expect(parseExamSession('{"startedAt":5}')).toEqual({ startedAt: 5, previousCode: '', finished: false });
  });
});
