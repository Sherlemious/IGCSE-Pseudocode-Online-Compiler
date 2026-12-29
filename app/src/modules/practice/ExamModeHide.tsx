'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { EXAM_MODE_EVENT, readExamSession } from './examMode';

/** Hints and the solution, gone while the question is answered under exam conditions. */
export default function ExamModeHide({ questionId, children }: { questionId: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // Reloaded in the middle of one: the editor's event may already have been sent.
    const session = readExamSession(questionId);
    setOn(!!session && !session.finished);
    const handler = (e: Event) => setOn((e as CustomEvent<{ on: boolean }>).detail.on);
    window.addEventListener(EXAM_MODE_EVENT, handler);
    return () => window.removeEventListener(EXAM_MODE_EVENT, handler);
  }, [questionId]);
  return (
    <>
      {on && <p className="mt-6 text-xs text-dark-text">Hints and the solution come back when you finish.</p>}
      {/* Hidden, not removed: they keep what was opened, and stay in the page for search engines. */}
      <div hidden={on}>{children}</div>
    </>
  );
}
