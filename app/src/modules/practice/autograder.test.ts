import { describe, expect, it, vi } from 'vitest';
import * as interpreter from '@/modules/interpreter';
import { gradeSubmission, gradeTestCases, MAX_OUTPUT_LINES } from './autograder';

const readFile = (name: string) => `DECLARE line : STRING
OPENFILE "${name}" FOR READ
WHILE NOT EOF("${name}") DO
READFILE "${name}", line
OUTPUT line
ENDWHILE
CLOSEFILE "${name}"
`;

describe('concurrent file grading', () => {
  it.each(['same filename', 'different filenames'])('isolates EOF across runs with %s', async (scenario) => {
    const secondName = scenario === 'same filename' ? 'names.txt' : 'other.txt';
    const results = await Promise.all([
      gradeSubmission(readFile('names.txt'), [], 'Ada', JSON.stringify({ 'names.txt': 'Ada' })),
      gradeSubmission(readFile(secondName), [], 'Grace\nLin', JSON.stringify({ [secondName]: 'Grace\nLin' })),
      gradeSubmission(readFile('empty.txt'), [], '', JSON.stringify({ 'empty.txt': '' })),
    ]);
    expect(results.map((result) => result.error)).toEqual([undefined, undefined, undefined]);
    expect(results.map((result) => result.passed)).toEqual([true, true, true]);
    expect(results.map((result) => result.actualOutput)).toEqual(['Ada', 'Grace\nLin', '']);
  });
});

const endlessLoop = `WHILE TRUE DO
  x <- 1
ENDWHILE
`;

describe('stopped runs', () => {
  it('lets the timer fire on CPU-only work with a frozen Worker clock', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      const code = 'FOR I <- 1 TO 12000\n X <- I\nNEXT I\n';
      const result = await gradeSubmission(code, [], '', null, 1);
      expect(result.error?.message).toContain('timed out');
    } finally {
      clock.mockRestore();
    }
  });

  it('fails a run that times out even if its output so far matches', async () => {
    const result = await gradeSubmission(`OUTPUT "Done"\n${endlessLoop}`, [], 'Done', null, 200);
    expect(result.passed).toBe(false);
    expect(result.error?.kind).toBe('timeout');
    expect(result.error?.hint).toMatch(/loop that never ends/);
    expect(result.actualOutput).toBe('Done');
  });

  it('stops as soon as the test inputs run out', async () => {
    const code = `DECLARE Name : STRING
WHILE TRUE DO
  INPUT Name
ENDWHILE
`;
    const result = await gradeSubmission(code, ['Ada'], '', null, 5_000);
    expect(result.passed).toBe(false);
    expect(result.error?.category).toBe('input_overflow');
    expect(result.executionMs).toBeLessThan(1_000);
  });

  it('stops a print loop at the output limit', async () => {
    const code = `WHILE TRUE DO
  OUTPUT "a"
ENDWHILE
`;
    const result = await gradeSubmission(code, [], '', null, 10_000);
    expect(result.passed).toBe(false);
    expect(result.error?.category).toBe('output_limit');
    expect(result.actualOutput.split('\n').length).toBeLessThanOrEqual(MAX_OUTPUT_LINES + 1);
  });
});

describe('gradeTestCases', () => {
  it('parses once per submission and isolates test files and EOF state', async () => {
    const parse = vi.spyOn(interpreter, 'parse');
    try {
      const tests = ['Ada', 'Lin'].map((name) => ({
        inputs: [], expectedOutput: name, initialFiles: JSON.stringify({ 'names.txt': name }),
      }));
      const results = await gradeTestCases(readFile('names.txt'), tests);
      expect(results.map((r) => r.passed)).toEqual([true, true]);
      expect(parse).toHaveBeenCalledTimes(1);
      const invalid = await gradeTestCases('OUTPUT (', tests);
      expect(invalid.map((r) => r.error?.kind)).toEqual(['parse', 'parse']);
      expect(parse).toHaveBeenCalledTimes(2);
    } finally {
      parse.mockRestore();
    }
  });

  it('shares a deterministic work budget across tests even before a timer can fire', async () => {
    const test = { inputs: [], expectedOutput: '1' };
    const results = await gradeTestCases('OUTPUT 1', [test, test, test], { totalSteps: 1 });
    expect(results[0].passed).toBe(true);
    expect(results[1].error).toMatchObject({ kind: 'timeout', message: 'Execution step limit reached' });
    expect(results[2].error?.message).toMatch(/earlier test timed out/);
  });

  it('grades each test in order', async () => {
    const code = `DECLARE N : INTEGER
INPUT N
OUTPUT N * 2
`;
    const results = await gradeTestCases(code, [
      { inputs: ['2'], expectedOutput: '4' },
      { inputs: ['5'], expectedOutput: '11' },
    ]);
    expect(results.map((r) => r.passed)).toEqual([true, false]);
  });

  it('skips the remaining tests after a timeout', async () => {
    const results = await gradeTestCases(
      endlessLoop,
      [{ inputs: [], expectedOutput: '' }, { inputs: [], expectedOutput: '' }],
      { testTimeoutMs: 200 },
    );
    expect(results.map((r) => r.error?.kind)).toEqual(['timeout', 'timeout']);
    expect(results[1].error?.message).toMatch(/earlier test timed out/);
    expect(results[1].executionMs).toBe(0);
  });
});
