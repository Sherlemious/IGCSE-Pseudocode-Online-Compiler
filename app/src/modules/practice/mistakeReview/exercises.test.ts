import { describe, expect, it } from 'vitest';
import { firstFailure, withLine } from '../lineProgram';
import { exerciseFor, FIX_LINE_EXERCISES, REVIEWABLE_HINTS } from './exercises';

describe('fix-this-line exercises', () => {
  it.each(FIX_LINE_EXERCISES.map((e) => [e.id, e] as const))('%s: fails as shown, for its own mistake, and passes fixed', async (_id, e) => {
    const broken = await firstFailure(e.lines, e.tests);
    expect(broken).not.toBeNull();
    expect(e.hints).toContain(broken?.error?.category);
    expect(await firstFailure(withLine(e.lines, e.at, e.answer), e.tests)).toBeNull();
  });

  it('has an exercise for every hint it claims, and unique ids', () => {
    for (const hint of REVIEWABLE_HINTS) expect(exerciseFor(hint, 0)).not.toBeNull();
    expect(new Set(FIX_LINE_EXERCISES.map((e) => e.id)).size).toBe(FIX_LINE_EXERCISES.length);
    expect(exerciseFor('no_viable_alternative', 0)).toBeNull();
  });

  it('shows another exercise next time where there is one', () => {
    expect(exerciseFor('undeclared_variable', 0)?.id).not.toBe(exerciseFor('undeclared_variable', 1)?.id);
  });
});
