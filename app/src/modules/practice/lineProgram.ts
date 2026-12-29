import { gradeTestCases, type GradeResult } from './autograder';

/** One run of a short exercise program. */
export interface ProgramTest {
  inputs: string[];
  output: string;
}

/** `lines` with line `at` (1-based) replaced. */
export function withLine(lines: readonly string[], at: number, text: string): string[] {
  return lines.map((line, i) => (i === at - 1 ? text : line));
}

/** Runs the program in the browser. Null when every test passes, else the first failure. */
export async function firstFailure(
  lines: readonly string[],
  tests: readonly ProgramTest[],
): Promise<(GradeResult & { test: ProgramTest }) | null> {
  const results = await gradeTestCases(
    lines.join('\n'),
    tests.map((t) => ({ inputs: t.inputs, expectedOutput: t.output })),
  );
  const at = results.findIndex((r) => !r.passed);
  return at < 0 ? null : { ...results[at], test: tests[at] };
}
