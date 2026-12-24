/** Moving a program from a lesson's editor into the playground. */
import { FILE_PREFIX, FILES_CHANGED_EVENT } from '@/modules/interpreter/storage';
import { withoutComments } from './codeText';
import type { LearnLesson } from './types';

/** sessionStorage: the program waiting for the playground to open it. */
const HANDOFF_KEY = 'playground_import_code';

const codeLines = (code: string | undefined) =>
  withoutComments(code ?? '').split('\n').filter((line) => line.trim()).length;

const readsInput = (code: string | undefined) => /^\s*INPUT\b/im.test(withoutComments(code ?? ''));

/**
 * Is this the student's own program and not an attempt at the lesson? Either it
 * asks for INPUT where the lesson has none, or it is far longer than the answer.
 */
export function looksLikeOwnProgram(lesson: LearnLesson, code: string): boolean {
  const lessonReadsInput =
    readsInput(lesson.solutionCode) || readsInput(lesson.starterCode) || !!lesson.tests?.some((t) => t.inputs.length);
  if (readsInput(code) && !lessonReadsInput) return true;
  const expected = Math.max(codeLines(lesson.solutionCode), codeLines(lesson.starterCode));
  return codeLines(code) >= Math.max(10, expected * 2 + 3);
}

export function handOffProgram(code: string): void {
  try {
    sessionStorage.setItem(HANDOFF_KEY, code);
  } catch {
    /* storage blocked: the playground opens without it */
  }
}

/**
 * The program handed over, saved as a playground file so that it survives a
 * reload and never replaces the program already in the main tab.
 */
export function takeHandedOffProgram(): { name: string; content: string } | null {
  try {
    const content = sessionStorage.getItem(HANDOFF_KEY);
    if (content === null) return null;
    sessionStorage.removeItem(HANDOFF_KEY);
    let name = 'my-program.pseudo';
    for (let n = 2; ; n++) {
      const existing = localStorage.getItem(FILE_PREFIX + name);
      if (existing === null || existing === content) break;
      name = `my-program-${n}.pseudo`;
    }
    localStorage.setItem(FILE_PREFIX + name, content);
    window.dispatchEvent(new CustomEvent(FILES_CHANGED_EVENT, { detail: { files: [name] } }));
    return { name, content };
  } catch {
    return null;
  }
}
