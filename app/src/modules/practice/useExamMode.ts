'use client';

import { useCallback, useEffect, useState } from 'react';
import { captureEvent } from '@/modules/interpreter/analytics';
import { closePrompt, silencePrompts } from '@/shared/lib/promptGate';
import { EXAM_MODE_EVENT, readExamSession, saveExamSession, type ExamSession } from './examMode';

/**
 * Exam conditions on one question. The caller owns the editor; this keeps the
 * session, tells the hints and solution to hide, and opens the dialog for `?exam=1`.
 */
export function useExamMode(questionId: string, available: boolean) {
  const [session, setSession] = useState<ExamSession | null>(null);
  const [dialog, setDialog] = useState<'start' | 'leave' | null>(null);
  const on = !!session && !session.finished;

  useEffect(() => {
    setSession(readExamSession(questionId));
  }, [questionId]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EXAM_MODE_EVENT, { detail: { on } }));
    if (!on) return;
    // Nothing pops up over an exam.
    silencePrompts('exam-mode');
    return () => closePrompt('exam-mode');
  }, [on]);

  useEffect(() => {
    if (!available) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('exam') !== '1') return;
    url.searchParams.delete('exam');
    window.history.replaceState(null, '', url.pathname + url.search);
    if (!readExamSession(questionId)) setDialog('start');
  }, [available, questionId]);

  const store = useCallback((next: ExamSession | null) => {
    saveExamSession(questionId, next);
    setSession(next);
  }, [questionId]);

  const start = useCallback((previousCode: string) => {
    store({ startedAt: Date.now(), previousCode, finished: false });
    setDialog(null);
    captureEvent('practice_exam_started', { question_id: questionId });
  }, [store, questionId]);

  /** Ends it. Gives back what was in the editor before. */
  const leave = useCallback(() => {
    if (session) captureEvent('practice_exam_left', { question_id: questionId, minutes: minutesSince(session) });
    store(null);
    setDialog(null);
    return session?.previousCode ?? '';
  }, [session, store, questionId]);

  /** Handed in. An earlier answer stays on offer until it is taken back or dropped. */
  const finish = useCallback(() => {
    if (!session) return;
    captureEvent('practice_exam_finished', { question_id: questionId, minutes: minutesSince(session) });
    store(session.previousCode.trim() ? { ...session, finished: true } : null);
  }, [session, store, questionId]);

  const dropEarlier = useCallback(() => store(null), [store]);

  return { session, on, dialog, setDialog, start, leave, finish, dropEarlier };
}

const minutesSince = (session: ExamSession) => Math.round((Date.now() - session.startedAt) / 60_000);
