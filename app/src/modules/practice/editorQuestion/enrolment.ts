/**
 * Who the in-editor question is for: someone whose first clean playground run
 * is happening now. Kept apart from the hook so the rule can be tested.
 */

export type EditorQuestionArm = 'test' | 'control';
export type EditorQuestionStatus = 'offered' | 'dismissed' | 'solved';

export interface EditorQuestionRecord {
  arm: EditorQuestionArm;
  status: EditorQuestionStatus;
  /** Title of the question picked, so a later run offers the same one. */
  title?: string;
}

export function parseRecord(raw: string | null): EditorQuestionRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<EditorQuestionRecord> | null;
    if (value?.arm !== 'test' && value?.arm !== 'control') return null;
    const status = value.status === 'dismissed' || value.status === 'solved' ? value.status : 'offered';
    return { arm: value.arm, status, title: typeof value.title === 'string' ? value.title : undefined };
  } catch {
    return null;
  }
}

/**
 * New here: no practice pointer shown yet, nothing solved in this browser, and no
 * clean run on an earlier day. Both arms use this one test, so they stay comparable.
 */
export function isNewToPractice(state: {
  pointerShown: boolean;
  solveDays: number;
  runDays: string[];
  today: string;
}): boolean {
  return !state.pointerShown && state.solveDays === 0 && !state.runDays.some((day) => day < state.today);
}
