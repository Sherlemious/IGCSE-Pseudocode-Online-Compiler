import { ALEVEL_COURSE_ID, IGCSE_COURSE_ID, type CourseId } from './types';

/** Set once the student picks an exam, so lesson 1 does not ask again. */
export const LEARN_EXAM_CHOICE_KEY = 'learn_exam_choice';

export function readExamChoice(): CourseId | null {
  try {
    const value = localStorage.getItem(LEARN_EXAM_CHOICE_KEY);
    if (value === IGCSE_COURSE_ID || value === ALEVEL_COURSE_ID) return value;
  } catch {
    /* private mode */
  }
  return null;
}

export function writeExamChoice(id: CourseId): void {
  try {
    localStorage.setItem(LEARN_EXAM_CHOICE_KEY, id);
  } catch {
    /* the bar may show again; harmless */
  }
}
