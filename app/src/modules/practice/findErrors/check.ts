import { firstFailure, withLine } from '../lineProgram';
import { plantedLines, type FindErrorsTask } from './tasks';

/**
 * `fixed`: an error, corrected. `not_yet`: an error, changed but still wrong.
 * `was_right`: a correct line that the change broke. `harmless`: a correct line
 * written another way.
 */
export type LineVerdict = 'fixed' | 'not_yet' | 'was_right' | 'harmless';

export interface FindErrorsResult {
  /** By line number. Only changed lines are in it. */
  verdicts: Record<number, LineVerdict>;
  fixed: number;
  total: number;
  solved: boolean;
}

/** Spacing at the ends of a line changes nothing. */
const same = (a: string, b: string) => a.trim() === b.trim();

/**
 * Each changed line is tried alone in the correct program, so one wrong fix never
 * hides a right one, and any wording that works counts.
 */
export async function checkFindErrors(task: FindErrorsTask, answer: readonly string[]): Promise<FindErrorsResult> {
  const shown = plantedLines(task);
  const verdicts: Record<number, LineVerdict> = {};
  for (let i = 0; i < shown.length; i++) {
    if (same(answer[i], shown[i])) continue;
    const line = i + 1;
    const works =
      same(answer[i], task.lines[i]) || (await firstFailure(withLine(task.lines, line, answer[i]), task.tests)) === null;
    const planted = task.errors.some((e) => e.line === line);
    verdicts[line] = planted ? (works ? 'fixed' : 'not_yet') : works ? 'harmless' : 'was_right';
  }
  const all = Object.values(verdicts);
  const fixed = all.filter((v) => v === 'fixed').length;
  return { verdicts, fixed, total: task.errors.length, solved: fixed === task.errors.length && !all.includes('was_right') };
}
