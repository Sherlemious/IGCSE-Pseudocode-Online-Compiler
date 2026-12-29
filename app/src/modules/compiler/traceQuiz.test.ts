import { describe, expect, it } from 'vitest';
import { traceProgramRows } from './traceTestHelper';
import { buildTraceQuiz, checkTrace, sameTraceValue, type TraceQuiz } from './traceQuiz';

async function quizFor(source: string, inputs: string[] = []): Promise<TraceQuiz> {
  const built = buildTraceQuiz(await traceProgramRows(source, inputs), source);
  if ('reason' in built) throw new Error(built.reason);
  return built.quiz;
}

const COUNTER = 'Total <- 0\nFOR i <- 1 TO 3\n  Total <- Total + i\nNEXT i\nOUTPUT "Total ", Total';

describe('buildTraceQuiz', () => {
  it('asks for every value, with OUTPUT last', async () => {
    const quiz = await quizFor(COUNTER);
    expect(quiz.columns).toEqual(['Total', 'i', 'OUTPUT']);
    expect(quiz.expected.Total.map((v) => v.value)).toEqual(['0', '1', '3', '6']);
    expect(quiz.expected.Total.map((v) => v.line)).toEqual([1, 3, 3, 3]);
    expect(quiz.expected.OUTPUT).toMatchObject([{ value: 'Total 6', line: 5 }]);
  });

  it('is solved by its own answer', async () => {
    const quiz = await quizFor(COUNTER);
    expect(checkTrace(quiz, quiz.answer)).toMatchObject({ solved: true, right: quiz.total, firstMiss: null });
  });

  it('cuts a long trace', async () => {
    const quiz = await quizFor('FOR i <- 1 TO 40\n  OUTPUT i\nNEXT i');
    expect(quiz).toMatchObject({ truncated: true, rowCount: 12 });
    expect(checkTrace(quiz, quiz.answer).solved).toBe(true);
  });

  it('refuses what cannot be worked out on paper', async () => {
    const random = 'x <- RANDOM()\ny <- 1\nz <- 2\nOUTPUT x';
    expect(buildTraceQuiz(await traceProgramRows(random), random)).toHaveProperty('reason');
    const tiny = 'OUTPUT "Hi"';
    expect(buildTraceQuiz(await traceProgramRows(tiny), tiny)).toHaveProperty('reason');
  });

  it('is not fooled by a string or a comment', async () => {
    const source = '// RANDOM()\na <- 1\nb <- 2\nOUTPUT "OPENFILE"';
    expect(buildTraceQuiz(await traceProgramRows(source), source)).toHaveProperty('quiz');
  });
});

describe('checkTrace', () => {
  it('does not mind where a new row starts', async () => {
    const quiz = await quizFor(COUNTER);
    const check = checkTrace(quiz, [
      ['0', '', ''],
      ['', '1', ''],
      ['1', '', ''],
      ['', '2', ''],
      ['3', '', ''],
      ['', '3', ''],
      ['6', '', 'total 6'],
      ...quiz.answer.slice(4).map((row) => ['', row[1], '']),
    ]);
    expect(check.solved).toBe(true);
  });

  it('marks the wrong value and points at the line it comes from', async () => {
    const quiz = await quizFor(COUNTER);
    const answers = quiz.answer.map((row) => [...row]);
    const r = answers.findIndex((row) => row[0] === '3');
    answers[r][0] = '4';
    const check = checkTrace(quiz, answers);
    expect(check.marks[r][0]).toBe('wrong');
    expect(check).toMatchObject({ solved: false, right: quiz.total - 1, firstMiss: { column: 'Total', nth: 3, line: 3 } });
  });

  it('keeps the values after a missing one right', async () => {
    const quiz = await quizFor(COUNTER);
    const answers = quiz.answer.map((row) => [...row]);
    answers[answers.findIndex((row) => row[0] === '1')][0] = '';
    expect(checkTrace(quiz, answers)).toMatchObject({ right: quiz.total - 1, firstMiss: { column: 'Total', nth: 2 } });
  });

  it('forgives an unchanged value written again', async () => {
    const quiz = await quizFor('a <- 1\nb <- 2\nb <- 3\nb <- 4');
    const check = checkTrace(quiz, [['1', '2'], ['1', '3'], ['1', '4']]);
    expect(check.marks[1][0]).toBe('repeat');
    expect(check.solved).toBe(true);
  });

  it('does not pass a table with extra values', async () => {
    const quiz = await quizFor('a <- 1\nb <- 2\nb <- 3\nb <- 4');
    expect(checkTrace(quiz, [['1', '2'], ['9', '3'], ['', '4']])).toMatchObject({ solved: false, right: 4, firstMiss: null });
  });
});

it('compares values the way a marker would', () => {
  expect(sameTraceValue('"Ali"', 'ali ')).toBe(true);
  expect(sameTraceValue('5.0', '5')).toBe(true);
  expect(sameTraceValue('TRUE', 'true')).toBe(true);
  expect(sameTraceValue('5', '6')).toBe(false);
});
