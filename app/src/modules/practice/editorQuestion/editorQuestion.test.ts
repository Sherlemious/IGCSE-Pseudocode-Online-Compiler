import { describe, expect, it } from 'vitest';
import { questions } from '../../../../prisma/seed';
import { gradeTestCases } from '../autograder';
import { isNewToPractice, parseRecord } from './enrolment';
import { EDITOR_QUESTIONS, pickEditorQuestion } from './questions';

const all = Object.entries(EDITOR_QUESTIONS);

describe('in-editor questions', () => {
  it.each(all)('%s: is a free, easy code question in the bank', (_key, q) => {
    const seed = questions.find((s) => s.title === q.title) as
      | { difficulty: string; isPremium?: boolean; answerFormat?: string }
      | undefined;
    expect(seed?.difficulty).toBe('EASY');
    expect(seed?.isPremium ?? false).toBe(false);
    expect(seed?.answerFormat ?? 'CODE').toBe('CODE');
  });

  it.each(all)('%s: the example shown is right', async (_key, q) => {
    const seed = questions.find((s) => s.title === q.title)!;
    const [graded] = await gradeTestCases(seed.solution!, [
      { inputs: q.exampleInput.split('\n'), expectedOutput: q.exampleOutput },
    ] as Parameters<typeof gradeTestCases>[1]);
    expect(graded.passed).toBe(true);
  });

  it.each(all)('%s: the starter runs but does not pass by itself', async (_key, q) => {
    const seed = questions.find((s) => s.title === q.title)!;
    const graded = await gradeTestCases(q.starter, seed.testCases as Parameters<typeof gradeTestCases>[1]);
    expect(graded.some((r) => r.error?.kind === 'parse')).toBe(false);
    expect(graded.every((r) => r.passed)).toBe(false);
  });

  it('uses file names that do not clash', () => {
    expect(new Set(all.map(([, q]) => q.fileName)).size).toBe(all.length);
  });
});

describe('pickEditorQuestion', () => {
  const pick = (code: string, mistake: Parameters<typeof pickEditorQuestion>[1] = null) => pickEditorQuestion(code, mistake);

  it('follows the hardest thing the program uses', () => {
    expect(pick('OUTPUT 1').question).toBe(EDITOR_QUESTIONS.sum);
    expect(pick('IF x > 1 THEN\n  OUTPUT x\nENDIF').question).toBe(EDITOR_QUESTIONS.absolute);
    expect(pick('FOR i <- 1 TO 3\n  IF i = 1 THEN\n OUTPUT i\nENDIF\nNEXT i').question).toBe(EDITOR_QUESTIONS.countdown);
    expect(pick('DECLARE a : ARRAY[1:3] OF INTEGER\nFOR i <- 1 TO 3\nNEXT i').question).toBe(EDITOR_QUESTIONS.ends);
    expect(pick('procedure Hi()\nOUTPUT 1\nendprocedure').question).toBe(EDITOR_QUESTIONS.oddEven);
  });

  it('ignores words in strings and comments', () => {
    expect(pick('// FOR later\nOUTPUT "IF you like, ARRAY"')).toEqual({ question: EDITOR_QUESTIONS.sum, pickedBy: 'default' });
  });

  it('treats the welcome program as no evidence of level', () => {
    expect(pick('// Welcome! Press Run\nIF a THEN\nENDIF').pickedBy).toBe('default');
  });

  it('puts the mistake they just fixed first', () => {
    expect(pick('FOR i <- 1 TO 3\nNEXT i', { hintId: 'output_missing_comma', detail: null })).toEqual({
      question: EDITOR_QUESTIONS.receipt,
      pickedBy: 'mistake',
    });
    expect(pick('OUTPUT 1', { hintId: 'missing_endif', detail: null }).pickedBy).toBe('default');
  });
});

describe('enrolment', () => {
  const base = { pointerShown: false, solveDays: 0, runDays: [] as string[], today: '2027-01-20' };

  it('takes only people whose first clean run is today', () => {
    expect(isNewToPractice(base)).toBe(true);
    expect(isNewToPractice({ ...base, runDays: ['2027-01-20'] })).toBe(true);
    expect(isNewToPractice({ ...base, runDays: ['2027-01-19'] })).toBe(false);
    expect(isNewToPractice({ ...base, pointerShown: true })).toBe(false);
    expect(isNewToPractice({ ...base, solveDays: 1 })).toBe(false);
  });

  it('reads back only records it understands', () => {
    expect(parseRecord(null)).toBeNull();
    expect(parseRecord('nope')).toBeNull();
    expect(parseRecord('null')).toBeNull();
    expect(parseRecord('{"arm":"other"}')).toBeNull();
    expect(parseRecord('{"arm":"test","status":"solved","title":"Count Down"}')).toEqual({
      arm: 'test',
      status: 'solved',
      title: 'Count Down',
    });
    expect(parseRecord('{"arm":"control","status":"?"}')).toEqual({ arm: 'control', status: 'offered', title: undefined });
  });
});
