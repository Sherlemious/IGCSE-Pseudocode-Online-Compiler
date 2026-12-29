import { describe, expect, it } from 'vitest';
import { firstFailure, withLine } from '../lineProgram';
import { checkFindErrors } from './check';
import { FIND_ERRORS_TASKS, plantedLines } from './tasks';

describe.each(FIND_ERRORS_TASKS.map((t) => [t.id, t] as const))('%s', (_id, task) => {
  it('works when it is correct', async () => {
    expect(await firstFailure(task.lines, task.tests)).toBeNull();
  });

  it('is broken by every planted error on its own', async () => {
    for (const e of task.errors) {
      expect(await firstFailure(withLine(task.lines, e.line, e.wrong), task.tests), `line ${e.line}`).not.toBeNull();
    }
  });

  it('is solved by the correct program, and not by the one shown', async () => {
    expect((await checkFindErrors(task, task.lines)).solved).toBe(true);
    expect(await checkFindErrors(task, plantedLines(task))).toMatchObject({ fixed: 0, solved: false, verdicts: {} });
  });
});

describe('checkFindErrors', () => {
  const task = FIND_ERRORS_TASKS[0];
  const shown = plantedLines(task);

  it('counts a right fix while other errors are still there', async () => {
    const result = await checkFindErrors(task, withLine(shown, 4, 'Count <- 0'));
    expect(result).toMatchObject({ fixed: 1, solved: false, verdicts: { 4: 'fixed' } });
  });

  it('accepts another wording that works', async () => {
    const result = await checkFindErrors(task, withLine(shown, 7, 'IF Mark > 49 THEN'));
    expect(result.verdicts).toEqual({ 7: 'fixed' });
  });

  it('says so when the line has an error but the fix is wrong', async () => {
    expect((await checkFindErrors(task, withLine(shown, 7, 'IF Mark < 50 THEN'))).verdicts).toEqual({ 7: 'not_yet' });
  });

  it('tells a broken line from one written another way', async () => {
    expect((await checkFindErrors(task, withLine(shown, 5, 'FOR i <- 1 TO 4'))).verdicts).toEqual({ 5: 'was_right' });
    expect((await checkFindErrors(task, withLine(shown, 11, 'OUTPUT "Passes: " , Count'))).verdicts).toEqual({ 11: 'harmless' });
  });
});
