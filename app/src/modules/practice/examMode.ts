/**
 * Exam conditions on a 15-mark question: an empty page, no Run, no hints, and a
 * clock. The start time and any answer they had are kept, so a reload carries on
 * and leaving early gives the old answer back.
 */

/** Paper 2 gives 1 hour 45 minutes for 75 marks. */
const MINUTES_PER_MARK = 105 / 75;
export const EXAM_MARKS = 15;
export const EXAM_MINUTES = Math.round(MINUTES_PER_MARK * EXAM_MARKS);

export interface ExamSession {
  startedAt: number;
  /** What was in the editor before. */
  previousCode: string;
  /** Handed in; kept only while the earlier answer can still be put back. */
  finished: boolean;
}

/** The question's hints and solution hide while this is on. */
export const EXAM_MODE_EVENT = 'practice:exam-mode';
const KEY = (questionId: string) => `practice_exam:${questionId}`;

export function parseExamSession(raw: string | null): ExamSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ExamSession> | null;
    return typeof value?.startedAt === 'number'
      ? { startedAt: value.startedAt, previousCode: typeof value.previousCode === 'string' ? value.previousCode : '', finished: value.finished === true }
      : null;
  } catch {
    return null;
  }
}

export function readExamSession(questionId: string): ExamSession | null {
  try {
    return parseExamSession(localStorage.getItem(KEY(questionId)));
  } catch {
    return null;
  }
}

export function saveExamSession(questionId: string, session: ExamSession | null): void {
  try {
    if (session) localStorage.setItem(KEY(questionId), JSON.stringify(session));
    else localStorage.removeItem(KEY(questionId));
  } catch {
    /* storage blocked: a reload ends the exam */
  }
}

/** "12:05 left", then "3:10 over". Time running out ends nothing. */
export function clockLabel(startedAt: number, now: number): { text: string; over: boolean } {
  const left = EXAM_MINUTES * 60 - Math.max(0, Math.floor((now - startedAt) / 1000));
  const abs = Math.abs(left);
  const clock = `${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
  return left >= 0 ? { text: `${clock} left`, over: false } : { text: `${clock} over`, over: true };
}
