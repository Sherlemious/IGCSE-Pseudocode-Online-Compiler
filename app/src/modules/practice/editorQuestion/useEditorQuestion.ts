'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import posthog from 'posthog-js';
import { captureEvent } from '@/modules/interpreter/analytics';
import { readPlaygroundMistake } from '@/modules/interpreter/lastMistake';
import { FILE_PREFIX, FILES_CHANGED_EVENT } from '@/modules/interpreter/storage';
import { RETURN_RUN_DAYS_KEY, localRunDay, parseRunDays } from '@/modules/onboarding/returnPass';
import { closePrompt, openPrompt } from '@/shared/lib/promptGate';
import { EDITOR_QUESTION_FLAG } from '@/modules/telemetry/experiments';
import { diagnoseOutput } from '../outputDiagnosis';
import { PLAYGROUND_PRACTICE_SHOWN_KEY } from '../playgroundPractice';
import { countSolveDays, recordSolveDay } from '../practiceStreak';
import {
  isNewToPractice,
  parseRecord,
  type EditorQuestionArm,
  type EditorQuestionRecord,
  type EditorQuestionStatus,
} from './enrolment';
import { EDITOR_QUESTIONS, pickEditorQuestion, type EditorQuestion, type PickedBy } from './questions';

const RECORD_KEY = 'editor_question';
const PROMPT_ID = 'editor_question';
const SURFACE = 'playground';

export interface EditorQuestionTestResult {
  hidden: boolean;
  passed: boolean;
  actualOutput?: string;
  expectedOutput?: string;
  inputs?: string[];
  error?: { kind: string; message: string; hint?: string; category?: string; line?: number } | null;
}

export interface EditorQuestionResult {
  passCount: number;
  totalCount: number;
  results: EditorQuestionTestResult[];
}

function forcedArm(): EditorQuestionArm | null {
  try {
    const value = new URLSearchParams(window.location.search).get('editor_question');
    return value === '1' ? 'test' : value === '0' ? 'control' : null;
  } catch {
    return null;
  }
}

/** This browser is in the test, in either half. */
export function inEditorQuestionTest(): boolean {
  try {
    return localStorage.getItem(RECORD_KEY) !== null;
  } catch {
    return false;
  }
}

function saveRecord(record: EditorQuestionRecord): void {
  try {
    localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    /* storage blocked: it can be offered again on a later visit */
  }
}

/**
 * The arm for this browser, decided once on the first clean run. Reading the
 * flag records the exposure, so it is read only for people who qualify. Null
 * when they don't, or when flags have not loaded.
 */
function enrol(title: string): EditorQuestionRecord | null {
  const forced = forcedArm();
  if (forced) return { arm: forced, status: 'offered', title };
  try {
    const stored = parseRecord(localStorage.getItem(RECORD_KEY));
    if (stored) return stored;
    const isNew = isNewToPractice({
      pointerShown: localStorage.getItem(PLAYGROUND_PRACTICE_SHOWN_KEY) === '1',
      solveDays: countSolveDays(),
      runDays: parseRunDays(localStorage.getItem(RETURN_RUN_DAYS_KEY)),
      today: localRunDay(new Date()),
    });
    if (!isNew) return null;
    const value = posthog.getFeatureFlag(EDITOR_QUESTION_FLAG);
    if (value !== 'test' && value !== 'control') return null;
    const record: EditorQuestionRecord = { arm: value, status: 'offered', title };
    saveRecord(record);
    return record;
  } catch {
    return null;
  }
}

/** Bank ids differ per database, so the question is found by title. Asked for once. */
let idsByTitle: Promise<Map<string, string>> | null = null;

function findQuestionId(title: string): Promise<string | undefined> {
  idsByTitle ??= fetch('/api/questions')
    .then(async (res) => {
      if (!res.ok) throw new Error(`questions ${res.status}`);
      const body = (await res.json()) as { questions: { id: string; title: string }[] };
      return new Map(body.questions.map((q) => [q.title, q.id]));
    })
    .catch((error: unknown) => {
      idsByTitle = null;
      throw error;
    });
  return idsByTitle.then((ids) => ids.get(title));
}

/** Their earlier attempt when there is one, else the starter, saved as a playground file. */
function openQuestionFile(question: EditorQuestion): string {
  try {
    const existing = localStorage.getItem(FILE_PREFIX + question.fileName);
    if (existing?.trim()) return existing;
    localStorage.setItem(FILE_PREFIX + question.fileName, question.starter);
    window.dispatchEvent(new CustomEvent(FILES_CHANGED_EVENT, { detail: { files: [question.fileName] } }));
  } catch {
    /* storage blocked: the tab still opens */
  }
  return question.starter;
}

interface Offer {
  question: EditorQuestion;
  pickedBy: PickedBy;
}

/**
 * One practice question inside the playground (experiment `editor-question`).
 * `offerAfterCleanRun` decides whether to show it; the page draws the offer under
 * the output and, once opened, the panel with the Check button.
 */
export function useEditorQuestion(openFile: (name: string, content: string) => void) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [started, setStarted] = useState(false);
  const [solved, setSolved] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<EditorQuestionResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const offerRef = useRef<Offer | null>(null);
  const checkingRef = useRef(false);

  // Leaving the page takes the panel down with it, so free its slot.
  useEffect(() => () => closePrompt(PROMPT_ID), []);

  const setStatus = useCallback((status: EditorQuestionStatus) => {
    const title = offerRef.current?.question.title;
    if (title && !forcedArm()) saveRecord({ arm: 'test', status, title });
  }, []);

  /** After a clean run of `code`. True for the test arm: nothing else should point at practice. */
  const offerAfterCleanRun = useCallback((code: string): boolean => {
    if (offerRef.current) return true;
    const picked = pickEditorQuestion(code, readPlaygroundMistake());
    const record = enrol(picked.question.title);
    if (record?.arm !== 'test') return false;
    // Solved or hidden before: they have had their pointer to practice.
    if (record.status !== 'offered') return true;
    const kept = Object.values(EDITOR_QUESTIONS).find((q) => q.title === record.title);
    const next: Offer = kept && kept !== picked.question ? { question: kept, pickedBy: 'default' } : picked;
    offerRef.current = next;
    setOffer(next);
    // It sits under the output and covers nothing, so it doesn't hold the slot. It
    // does start the quiet time: no card or toast should land right after it.
    openPrompt(PROMPT_ID);
    closePrompt(PROMPT_ID);
    captureEvent('editor_question_offered', { question_title: next.question.title, picked_by: next.pickedBy });
    return true;
  }, []);

  const start = useCallback(() => {
    const current = offerRef.current;
    if (!current) return;
    const { question, pickedBy } = current;
    openPrompt(PROMPT_ID);
    openFile(question.fileName, openQuestionFile(question));
    if (started) return;
    setStarted(true);
    captureEvent('editor_question_opened', { question_title: question.title, picked_by: pickedBy });
    findQuestionId(question.title)
      .then((id) => id && captureEvent('practice_opened', { question_id: id, surface: SURFACE }))
      .catch(() => {
        /* Check asks again and says so if it still fails */
      });
  }, [openFile, started]);

  const dismiss = useCallback(() => {
    const current = offerRef.current;
    if (!current) return;
    if (!solved) {
      captureEvent('editor_question_dismissed', { question_title: current.question.title, started });
      setStatus('dismissed');
    }
    offerRef.current = null;
    setOffer(null);
    closePrompt(PROMPT_ID);
  }, [solved, started, setStatus]);

  const check = useCallback(
    async (code: string) => {
      const current = offerRef.current;
      if (!current || checkingRef.current || !code.trim()) return;
      checkingRef.current = true;
      setChecking(true);
      setCheckError(null);
      try {
        const id = await findQuestionId(current.question.title);
        if (!id) throw new Error('question missing');
        const res = await fetch(`/api/questions/${id}/grade`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
          setCheckError(typeof body?.error === 'string' ? body.error : 'The check did not work. Please try again.');
          return;
        }
        const data = (await res.json()) as EditorQuestionResult;
        const allPassed = data.passCount === data.totalCount;
        setResult(data);
        const firstFail = data.results.find((r) => !r.passed);
        const visibleMiss = data.results.find((r) => !r.passed && !r.error && !r.hidden);
        captureEvent('practice_graded', {
          question_id: id,
          surface: SURFACE,
          pass_count: data.passCount,
          total_count: data.totalCount,
          solved: allPassed,
          fail_kind: firstFail ? (firstFail.error?.kind ?? 'wrong_output') : null,
          error_category: firstFail?.error ? (firstFail.error.category ?? firstFail.error.kind) : null,
          output_detail: visibleMiss
            ? diagnoseOutput(visibleMiss.expectedOutput ?? '', visibleMiss.actualOutput ?? '').detail
            : null,
        });
        if (allPassed && !solved) {
          setSolved(true);
          setStatus('solved');
          captureEvent('practice_solved', { question_id: id, surface: SURFACE });
          const day = recordSolveDay();
          if (day.extended) captureEvent('practice_streak_extended', { question_id: id, streak: day.streak });
        }
      } catch {
        setCheckError('Could not reach the checker. Check your connection and try again.');
      } finally {
        checkingRef.current = false;
        setChecking(false);
      }
    },
    [solved, setStatus],
  );

  return useMemo(
    () => ({
      question: offer?.question ?? null,
      pickedBy: offer?.pickedBy ?? null,
      /** The playground tab the question lives in. */
      tabId: offer ? `file:${offer.question.fileName}` : null,
      started,
      solved,
      checking,
      result,
      checkError,
      offerAfterCleanRun,
      start,
      dismiss,
      check,
    }),
    [offer, started, solved, checking, result, checkError, offerAfterCleanRun, start, dismiss, check],
  );
}
