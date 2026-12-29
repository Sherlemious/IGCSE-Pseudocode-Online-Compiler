'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { CodeMirrorEditor, EditorUndoButtons, RunStatusLine, TerminalInput, TraceTable, traceProgram, useEditorHistory } from '@/modules/compiler/editor';
import SplitDivider from '@/shared/ui/SplitDivider';
import { ConfirmDialog } from '@/shared/ui/Modal';
import PracticeStartGate from './PracticeStartGate';
import GradeAuthSheet, { PENDING_GRADE_KEY } from './GradeAuthSheet';
import { useInterpreter, type ErrorInfo } from '@/modules/interpreter/useInterpreter';
import { captureEvent, captureFixApplied } from '@/modules/interpreter/analytics';
import { findQuickFix } from '@/modules/interpreter/quickFix';
import { diagnoseOutput } from './outputDiagnosis';
import { PRACTICE_CHECK_HELP_FLAG, usePracticeVariant } from './practiceCoach';
import ExamMarkingPanel from './ExamMarkingPanel';
import { ExamClock, ExamModeDialogs, EarlierAnswerBar } from './ExamModeParts';
import { readExamSession } from './examMode';
import { useExamMode } from './useExamMode';
import { useHydratedFlag } from '@/modules/telemetry/useHydratedFlag';
import { EXAM_MARKING_FLAG } from '@/modules/billing/featureFlags';
import { suggestLearnPath } from '@/modules/learn/learnNudge';
import PracticePassOffer from './PracticePassOffer';
import { readStreak, recordSolveDay } from './practiceStreak';
import { authHref } from '@/modules/auth/callback';
import { AUTOSAVE_DELAY, loadSplitPercent } from '@/shared/lib/persist';
import { SPLIT_PRACTICE_KEY } from './constants';
import { toast } from 'sonner';
import {
  Play,
  Square,
  Bug,
  Table2,
  SkipForward,
  FastForward,
  RotateCcw,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  ChevronRight,
  Terminal,
  ClipboardCheck,
  GraduationCap,
  Trash2,
  EyeOff,
  Lightbulb,
  BookOpen,
  FileText,
  Timer,
  LayoutTemplate,
  PenLine,
  Flame,
  ArrowRight,
} from 'lucide-react';

/* ── Types ──────────────────────────────────────────────── */

interface GradeResultItem {
  testCaseId: string;
  description: string | null;
  hidden: boolean;
  passed: boolean;
  actualOutput?: string;
  expectedOutput?: string;
  inputs?: string[];
  error?: { kind: string; message: string; hint?: string; category?: string; line?: number } | null;
  executionMs: number;
}

interface GradeResponse {
  results: GradeResultItem[];
  passCount: number;
  totalCount: number;
}

interface Props {
  questionId: string;
  starterCode: string;
  savedCode?: string | null;
  preloadedFileNames?: string[];
  /** EASY grades anonymously; MEDIUM/HARD open the in-page auth sheet. */
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  /** Offer "Mark it like an examiner" under the results (15-mark questions, flag on). */
  examMarking?: boolean;
}

/** How the editor was seeded for a fresh question. */
type StartMode = 'template' | 'scratch';

/* ── Helpers ────────────────────────────────────────────── */

const STORAGE_KEY = (id: string) => `practice_code:${id}`;
const MODE_KEY = (id: string) => `practice_mode:${id}`;

function errorLabel(kind: string): string {
  switch (kind) {
    case 'timeout': return 'Timed out';
    case 'parse':   return 'Syntax error';
    case 'runtime': return 'Runtime error';
    default:        return 'Error';
  }
}

function errorHint(error: NonNullable<GradeResultItem['error']>): string {
  if (error.kind === 'timeout')
    return `${error.message} \u2014 check for infinite loops or missing loop counters.`;
  const text = error.hint ?? error.message;
  return error.line ? `Line ${error.line}: ${text}` : text;
}

/* ── Component ──────────────────────────────────────────── */

export default function PracticeWorkspace({ questionId, starterCode, savedCode, preloadedFileNames, difficulty, examMarking = false }: Props) {
  /* ── Auth (for the LeetCode-style grade gate) ───────── */
  const { status: authStatus, update: updateSession } = useSession();

  /* ── Code + start-mode state ────────────────────────── */
  const [code, setCode] = useState(savedCode ?? '');
  // `mode === null` means the "choose your start" gate is showing (only once `ready`).
  const [mode, setMode] = useState<StartMode | null>(null);
  const [ready, setReady] = useState(false);
  const prevModeRef = useRef<StartMode | null>(null);
  const hasTemplate = starterCode.trim().length > 0;

  // Resolve the initial editor state on the client. localStorage isn't available
  // during SSR, so deferring to a mount effect avoids a hydration mismatch and
  // keeps the gate decision (which depends on local progress) client-only.
  useEffect(() => {
    const localCode = (() => {
      try { return localStorage.getItem(STORAGE_KEY(questionId)); } catch { return null; }
    })();
    const storedMode = (() => {
      try { return localStorage.getItem(MODE_KEY(questionId)) as StartMode | null; } catch { return null; }
    })();

    const exam = readExamSession(questionId);
    if (exam && !exam.finished) {
      // Reloaded under exam conditions: this attempt, not the saved answer.
      setCode(localCode ?? '');
      setMode('scratch');
    } else if (savedCode) {
      // Server-saved progress → continue where they left off.
      setCode(savedCode);
      setMode(storedMode ?? 'template');
    } else if (localCode != null) {
      // Local draft exists → continue it.
      setCode(localCode);
      setMode(storedMode ?? (hasTemplate ? 'template' : 'scratch'));
    } else if (!hasTemplate) {
      // No scaffold to offer → straight to a blank editor.
      setCode('');
      setMode('scratch');
    } else {
      // Fresh question with a template available → show the chooser.
      setMode(null);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionId]);

  // Analytics: one practice_opened per question view (fires for anonymous users too).
  useEffect(() => {
    captureEvent('practice_opened', { question_id: questionId });
  }, [questionId]);

  const chooseMode = useCallback((next: StartMode) => {
    const seed = next === 'template' ? starterCode : '';
    setMode(next);
    setCode(seed);
    prevModeRef.current = null;
    try {
      localStorage.setItem(MODE_KEY(questionId), next);
      localStorage.setItem(STORAGE_KEY(questionId), seed);
    } catch { /* storage full / unavailable */ }
  }, [questionId, starterCode]);

  const reopenGate = useCallback(() => {
    prevModeRef.current = mode;
    setMode(null);
  }, [mode]);

  const cancelGate = useCallback(() => {
    if (prevModeRef.current) {
      setMode(prevModeRef.current);
      prevModeRef.current = null;
    }
  }, []);

  /* ── Interpreter ────────────────────────────────────── */
  const {
    entries, runInfo, isRunning, waitingForInput,
    isStepping, debugLine, debugVariables, errorLine, errorFocusKey, breakpoints,
    errorInfo, noteFixApplied, noteErrorHelp, dismissErrorInfo,
    traceRows, maxTraceRows,
    run, debugRun, step, continueExecution, provideInput, stop, clearEntries, toggleBreakpoint,
  } = useInterpreter({ feature: 'practice', questionId });
  const { actionsRef, history, onHistoryChange, undo, redo } = useEditorHistory();
  const cursorLineRef = useRef<number | undefined>(undefined);

  /* ── Output panel ───────────────────────────────────── */
  const [activeTab, setActiveTab] = useState<'output' | 'results' | 'trace'>('output');
  const [splitPercent, setSplitPercent] = useState(55);
  const splitPercentRef = useRef(splitPercent);
  useEffect(() => { splitPercentRef.current = splitPercent; }, [splitPercent]);
  useEffect(() => { setSplitPercent(loadSplitPercent(SPLIT_PRACTICE_KEY, 55, 20, 80)); }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  /* ── Grading ────────────────────────────────────────── */
  const [isGrading, setIsGrading] = useState(false);
  const [gradeResponse, setGradeResponse] = useState<GradeResponse | null>(null);
  const [applyFixKey, setApplyFixKey] = useState(0);
  const checkHelp = usePracticeVariant(PRACTICE_CHECK_HELP_FLAG);
  // Quick fix for a Check that ended in a parse error. Worked out once when the
  // result arrives, and shown only while the code is still the code that was
  // checked: any edit, Run or new Check hides it.
  const [gradeFix, setGradeFix] = useState<{ info: ErrorInfo; code: string } | null>(null);
  const syntaxFix = checkHelp === 'test' && gradeFix && gradeFix.code === code ? gradeFix.info : null;
  const fixOffered = useRef<string | null>(null);
  useEffect(() => {
    if (checkHelp !== 'test' || !syntaxFix?.fix || !gradeResponse) return;
    const key = `${questionId}:${syntaxFix.line}:${syntaxFix.fix.id}`;
    if (fixOffered.current === key) return;
    fixOffered.current = key;
    captureEvent('practice_fix_offered', {
      question_id: questionId,
      hint_id: syntaxFix.category,
      fix_id: syntaxFix.fix.id,
      line: syntaxFix.line,
    });
  }, [checkHelp, syntaxFix, gradeResponse, questionId]);
  const [gradingError, setGradingError] = useState<string | null>(null);
  const [showFailuresOnly, setShowFailuresOnly] = useState(false);
  // Days in a row with a solve (this browser). Read after mount: localStorage.
  const [streakDays, setStreakDays] = useState(0);
  useEffect(() => {
    setStreakDays(readStreak().streak);
  }, []);
  // In-page auth prompt for Medium/Hard grading by an anonymous student.
  const [sheetOpen, setSheetOpen] = useState(false);

  /* ── Confirm dialogs + mobile view + jump to line ───── */
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'editor' | 'output'>('editor');
  // Examiner marking from the toolbar (15-mark questions): until Nov 2026 it sat
  // under the test results only, and nobody opened it. The panel picks the
  // request up when the Results tab shows it.
  const examMarkingOn = useHydratedFlag(EXAM_MARKING_FLAG);
  const [pendingMark, setPendingMark] = useState<'toolbar' | 'exam' | null>(null);
  const clearPendingMark = useCallback(() => setPendingMark(null), []);
  const requestExamMarking = () => {
    setActiveTab('results');
    setMobileView('output');
    setPendingMark('toolbar');
  };
  const [jumpToLine, setJumpToLine] = useState<number | null>(null);
  const exam = useExamMode(questionId, examMarking && examMarkingOn === true);
  const examOn = exam.on;
  // After an exam the marking is what they came for: it goes above the tests, and no toast covers it.
  const [markFirst, setMarkFirst] = useState(false);
  const markFirstRef = useRef(false);

  /* ── Input field (for terminal INPUT prompts) ───────── */

  /* ── Autosave ───────────────────────────────────────── */
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!ready || mode === null) return; // don't persist the preview seed while the gate is open
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY(questionId), code); } catch { /* full */ }
    }, AUTOSAVE_DELAY);
    return () => clearTimeout(saveTimer.current);
  }, [code, questionId, ready, mode]);

  /* ── Auto-scroll terminal ──────────────────────────── */
  useEffect(() => {
    if (activeTab === 'output' && scrollRef.current) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
      });
    }
  }, [entries, waitingForInput, activeTab]);

  /* ── Pull back to Output when input is needed ──────────
     The INPUT field is only rendered in the Output tab, so if the student is on
     the Trace (or Results) tab when the program asks for input, switch them back
     so they can type. Fire only on the false→true edge to avoid fighting a
     deliberate tab switch while paused. */
  const activeTabRef = useRef(activeTab);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  const runCheckNudgeSentRef = useRef(false);
  useEffect(() => {
    runCheckNudgeSentRef.current = false;
  }, [questionId]);
  useEffect(() => {
    if (waitingForInput) {
      setMobileView('output');
      if (activeTabRef.current !== 'output') {
        setActiveTab('output');
        toast.info('Input needed — switched to the Output tab');
      }
    }
  }, [waitingForInput]);

  const showRunCheckNudge =
    !isRunning && !isGrading && !gradeResponse && entries.length > 0 && !entries.some((e) => e.kind === 'error' || e.kind === 'notice');

  useEffect(() => {
    if (showRunCheckNudge && !runCheckNudgeSentRef.current) {
      runCheckNudgeSentRef.current = true;
      captureEvent('practice_run_check_nudge_shown', { question_id: questionId });
    }
  }, [showRunCheckNudge, questionId]);

  /* ── Handlers ───────────────────────────────────────── */
  const handleRun = useCallback(async () => {
    if (!code.trim() || isRunning || examOn) return;
    setGradeFix(null);
    setActiveTab('output');
    setMobileView('output');
    await run(code, { cursorLine: cursorLineRef.current });
  }, [code, isRunning, run, examOn]);

  const handleDebug = useCallback(async () => {
    if (!code.trim() || isRunning) return;
    setGradeFix(null);
    setActiveTab('output');
    await debugRun(code, { cursorLine: cursorLineRef.current });
  }, [code, isRunning, debugRun]);

  const handleGrade = useCallback(async () => {
    if (!code.trim() || isGrading || isRunning) return;
    setIsGrading(true);
    setGradeResponse(null);
    setGradeFix(null);
    setGradingError(null);
    setActiveTab('results');
    setMobileView('output');

    try {
      const res = await fetch(`/api/questions/${questionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        // Prefer a clean JSON `error` message (e.g. rate-limit / access errors);
        // fall back to raw text for unexpected failures.
        const body = await res.json().catch(() => null);
        const message = body && typeof body.error === 'string' ? body.error : null;
        if (res.status === 401 && body?.code === 'AUTH_REQUIRED') {
          // Medium/Hard needs an account — open the in-page sheet, not a red
          // error. (Also covers the brief `authStatus === 'loading'` race.)
          setSheetOpen(true);
        } else if (res.status === 429) {
          setGradingError(message ?? 'You are grading too fast. Please wait a moment and try again.');
        } else {
          setGradingError(message ?? `Server error (${res.status}). Please try again.`);
        }
        return;
      }
      const data: GradeResponse = await res.json();
      setGradeResponse(data);
      setMobileView('output');
      const allPassed = data.passCount === data.totalCount;
      // Why the first failing test failed — the Check button's equivalent of hint_shown.
      const firstFail = data.results.find((r) => !r.passed);
      const visibleMiss = data.results.find((r) => !r.passed && !r.error && !r.hidden);
      const outputDetail = visibleMiss
        ? diagnoseOutput(visibleMiss.expectedOutput ?? '', visibleMiss.actualOutput ?? '').detail
        : null;
      const offeredFix = firstFail?.error?.kind === 'parse' ? findQuickFix(code, firstFail.error.line) : null;
      if (checkHelp === 'test' && offeredFix && firstFail?.error && firstFail.error.line != null) {
        setGradeFix({
          code,
          info: {
            errorType: 'parse',
            category: firstFail.error.category ?? 'parse',
            line: firstFail.error.line,
            message: firstFail.error.hint ?? firstFail.error.message,
            fix: offeredFix,
            unchanged: false,
          },
        });
      }
      captureEvent('practice_graded', {
        question_id: questionId,
        pass_count: data.passCount,
        total_count: data.totalCount,
        solved: allPassed,
        fail_kind: firstFail ? (firstFail.error?.kind ?? 'wrong_output') : null,
        error_category: firstFail?.error ? (firstFail.error.category ?? firstFail.error.kind) : null,
        output_detail: outputDetail,
        has_fix: !!offeredFix,
        fix_id: offeredFix?.id ?? null,
      });
      if (checkHelp === 'test' && outputDetail) {
        captureEvent('practice_output_diagnosed', {
          question_id: questionId,
          detail: outputDetail,
        });
      }
      if (allPassed) {
        captureEvent('practice_solved', { question_id: questionId });
        const day = recordSolveDay();
        setStreakDays(day.streak);
        if (day.extended) {
          captureEvent('practice_streak_extended', { question_id: questionId, streak: day.streak });
        }
        if (!markFirstRef.current) setTimeout(() => suggestLearnPath('practice'), 1200);
      }
      window.dispatchEvent(new CustomEvent('practice:graded', {
        detail: {
          isSolved: allPassed,
          allPassed,
          passCount: data.passCount,
          totalCount: data.totalCount,
        },
      }));
    } catch {
      setGradingError('Failed to connect to the grading server. Please try again.');
    } finally {
      setIsGrading(false);
    }
  }, [code, isGrading, isRunning, questionId, checkHelp]);

  // "Check My Answer" entry point. Easy grades anonymously; Medium/Hard open the
  // in-page auth sheet when signed out rather than bouncing to /auth/signin. The
  // server still enforces this (401 AUTH_REQUIRED) for the loading-state race.
  const attemptGrade = useCallback(() => {
    if (difficulty !== 'EASY' && authStatus === 'unauthenticated') {
      setSheetOpen(true);
      return;
    }
    handleGrade();
  }, [difficulty, authStatus, handleGrade]);

  // After returning from Google OAuth (?check=1) or an in-page sign-in, run the
  // grade the student asked for before authenticating. Fires once.
  const autoGradeFired = useRef(false);
  useEffect(() => {
    if (!ready || authStatus !== 'authenticated' || autoGradeFired.current) return;
    let pending = false;
    try {
      pending =
        new URLSearchParams(window.location.search).get('check') === '1' ||
        sessionStorage.getItem(PENDING_GRADE_KEY(questionId)) === '1';
    } catch { pending = false; }
    if (!pending) return;

    autoGradeFired.current = true;
    try { sessionStorage.removeItem(PENDING_GRADE_KEY(questionId)); } catch { /* ignore */ }
    // Strip ?check=1 without a router navigation (avoids remounting the workspace
    // mid-grade); replaceState just updates the URL bar.
    try { window.history.replaceState(null, '', `/practice/${questionId}`); } catch { /* ignore */ }
    if (code.trim()) handleGrade();
  }, [ready, authStatus, questionId, code, handleGrade]);

  // In template mode "reset" restores the scaffold; in scratch mode it clears the editor.
  const resetTarget = mode === 'scratch' ? '' : starterCode;
  const handleReset = useCallback(() => {
    if (code === resetTarget) return;
    setResetConfirmOpen(true);
  }, [code, resetTarget]);

  /* ── Keyboard shortcuts ─────────────────────────────── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        if (!examOn) attemptGrade();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRun();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleRun, attemptGrade, examOn]);

  /* ── Vertical resize drag ──────────────────────────── */
  const handleDragStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    dragging.current = true;
    const onMove = (ev: MouseEvent | TouchEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const clientPos = 'touches' in ev ? ev.touches[0] : ev;
      const pct = ((clientPos.clientY - rect.top) / rect.height) * 100;
      setSplitPercent(Math.max(20, Math.min(80, pct)));
    };
    const onEnd = () => {
      dragging.current = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try { localStorage.setItem(SPLIT_PRACTICE_KEY, String(splitPercentRef.current)); } catch { /* ignore */ }
    };
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onMove);
    document.addEventListener('touchend', onEnd);
    // A cancelled touch (e.g. divider unmounts mid-drag) fires touchcancel,
    // not touchend — clean up on both so a stale drag can't hijack scrolling.
    document.addEventListener('touchcancel', onEnd);
  }, []);

  /* ── Derived state ──────────────────────────────────── */
  const busy = isRunning || isGrading;

  /* ── Desktop detection for split pane sizing ─────── */
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const update = () => setIsDesktop(window.innerWidth >= 1024);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  /* ── Exam conditions ────────────────────────────────── */
  // Written straight away, not after the autosave delay: a reload must find it.
  const replaceCode = (next: string) => {
    setCode(next);
    try { localStorage.setItem(STORAGE_KEY(questionId), next); } catch { /* full */ }
  };
  const hasOwnWork = code.trim() !== '' && code.trim() !== starterCode.trim();
  const startExam = () => {
    toast.dismiss();
    stop();
    clearEntries();
    dismissErrorInfo();
    setGradeResponse(null);
    setGradeFix(null);
    setGradingError(null);
    setMobileView('editor');
    exam.start(hasOwnWork ? code : '');
    prevModeRef.current = null;
    setMode('scratch');
    replaceCode('');
  };
  const leaveExam = () => {
    const before = exam.leave();
    let chosen: StartMode | null = null;
    try { chosen = localStorage.getItem(MODE_KEY(questionId)) as StartMode | null; } catch { /* unavailable */ }
    replaceCode(before || (chosen !== 'scratch' && hasTemplate ? starterCode : ''));
    // Started from the chooser: back to it.
    setMode(chosen ?? (before || !hasTemplate ? 'scratch' : null));
  };
  const finishExam = () => {
    exam.finish();
    setPendingMark('exam');
    markFirstRef.current = true;
    setMarkFirst(true);
    attemptGrade();
  };
  const examDialogs = (
    <ExamModeDialogs
      questionId={questionId}
      dialog={exam.dialog}
      signedIn={authStatus === 'authenticated'}
      hasWork={examOn ? !!exam.session?.previousCode : hasOwnWork}
      onStart={startExam}
      onLeave={leaveExam}
      onClose={() => exam.setDialog(null)}
    />
  );
  const canStartExam = examMarking && examMarkingOn === true && !examOn;

  /* ── Render ─────────────────────────────────────────── */
  // Resolving local progress (client-only) — brief, avoids flashing the wrong pane.
  if (!ready) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center bg-background">
        <span className="inline-block h-6 w-6 rounded-full border-2 border-primary/25 border-t-primary animate-spin" />
      </div>
    );
  }

  // Fresh question with a scaffold available → let the student choose how to begin.
  if (mode === null) {
    return (
      <>
        <PracticeStartGate
          starterCode={starterCode}
          hasExistingWork={code.trim() !== '' && code !== starterCode}
          onChoose={chooseMode}
          onCancel={prevModeRef.current ? cancelGate : undefined}
          onExam={canStartExam ? () => exam.setDialog('start') : undefined}
          paused={exam.dialog !== null}
        />
        {examDialogs}
      </>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* ── Toolbar ──────────────────────────────────── */}
      <div className="h-9 bg-surface border-b border-border flex items-center justify-between px-2 shrink-0">
        {/* Left: start-mode chip + reset */}
        <div className="flex items-center gap-1">
          {hasTemplate && !examOn && (
            <>
              <button
                onClick={reopenGate}
                disabled={busy}
                className="flex items-center gap-1.5 px-2 py-1 text-xs text-dark-text hover:text-light-text
                  hover:bg-background rounded transition-colors disabled:opacity-30 disabled:pointer-events-none"
                title="Change how you started"
              >
                {mode === 'scratch'
                  ? <PenLine className="h-3.5 w-3.5" />
                  : <LayoutTemplate className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{mode === 'scratch' ? 'Scratch' : 'Template'}</span>
              </button>
              <div className="w-px h-4 bg-border mx-0.5" />
            </>
          )}
          <EditorUndoButtons
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            onUndo={undo}
            onRedo={redo}
            disabled={busy}
          />
          {examOn && exam.session && <ExamClock startedAt={exam.session.startedAt} />}
          {!examOn && (
          <button
            onClick={handleReset}
            disabled={busy || code === resetTarget}
            className="flex items-center gap-1 px-2 py-1 text-xs text-dark-text hover:text-light-text
              hover:bg-background rounded transition-colors disabled:opacity-30 disabled:pointer-events-none"
            title={mode === 'scratch' ? 'Clear all code' : 'Reset to starter code'}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{mode === 'scratch' ? 'Clear' : 'Reset'}</span>
          </button>
          )}
          {canStartExam && (
            <button
              onClick={() => exam.setDialog('start')}
              disabled={busy}
              // On phones the start chooser offers it: the toolbar is full.
              className={`${hasTemplate ? 'hidden sm:flex' : 'flex'} items-center gap-1.5 whitespace-nowrap px-2 py-1 text-xs text-dark-text hover:text-light-text
                hover:bg-background rounded transition-colors disabled:opacity-30 disabled:pointer-events-none`}
              title="Write this answer under exam conditions"
              aria-label="Exam conditions"
            >
              <Timer className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Exam conditions</span>
            </button>
          )}
        </div>

        {/* Right: execution + grade controls */}
        {examOn ? (
          <div className="flex items-center gap-1">
            <button
              onClick={() => exam.setDialog('leave')}
              className="rounded px-2 py-1 text-xs text-dark-text transition-colors hover:bg-background hover:text-light-text"
            >
              Leave
            </button>
            <button
              onClick={finishExam}
              disabled={!code.trim()}
              className="whitespace-nowrap rounded bg-primary px-3 py-1 text-xs font-semibold text-on-primary transition-colors
                hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Finish and mark it
            </button>
          </div>
        ) : (
        <div className="flex items-center gap-0.5">
          {/* Debug step/continue controls */}
          {isStepping && (
            <>
              <button
                onClick={step}
                className="flex items-center gap-1 px-2 py-1 text-xs text-info hover:bg-info/10 rounded transition-colors"
                title="Step Over (next statement)"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Step</span>
              </button>
              <button
                onClick={continueExecution}
                className="flex items-center gap-1 px-2 py-1 text-xs text-success hover:bg-success/10 rounded transition-colors"
                title="Continue execution"
              >
                <FastForward className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Continue</span>
              </button>
            </>
          )}

          {/* Stop */}
          {isRunning && (
            <button
              onClick={stop}
              className="flex items-center gap-1 px-2 py-1 text-xs text-error hover:bg-error/10 rounded transition-colors"
              title="Stop (Ctrl+Shift+K)"
            >
              <Square className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          )}

          {/* Debug & Run */}
          {!isRunning && !isGrading && (
            <>
              <button
                onClick={handleDebug}
                disabled={!code.trim()}
                className="flex items-center gap-1 px-2 py-1 text-xs text-warning hover:bg-warning/10 rounded
                  transition-colors disabled:opacity-50 disabled:pointer-events-none"
                title="Debug (step through code)"
              >
                <Bug className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Debug</span>
              </button>
              <button
                onClick={handleRun}
                disabled={!code.trim()}
                className="flex items-center gap-1 px-2 py-1 text-xs text-success hover:bg-success/10 rounded
                  transition-colors disabled:opacity-50 disabled:pointer-events-none"
                title="Run Code (Ctrl+Enter)"
              >
                <Play className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Run</span>
              </button>
            </>
          )}

          {/* Divider */}
          <div className="w-px h-4 bg-border mx-1" />

          {/* Grade */}
          <button
            onClick={attemptGrade}
            disabled={busy || !code.trim()}
            className="shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded
              bg-primary/15 text-primary hover:bg-primary/25 transition-colors
              disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            title="Check My Answer (Ctrl+Shift+Enter)"
          >
            {isGrading ? (
              <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
            ) : (
              <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">{isGrading ? 'Checking\u2026' : 'Check My Answer'}</span>
            <span className="sm:hidden">{isGrading ? 'Checking\u2026' : 'Check'}</span>
          </button>
          {examMarking && examMarkingOn && (
            <button
              onClick={requestExamMarking}
              disabled={busy || !code.trim()}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2 py-1 text-xs font-medium rounded sm:px-3
                border border-primary/40 text-light-text hover:bg-primary/10 transition-colors
                disabled:opacity-50 disabled:cursor-not-allowed"
              title="See what a Paper 2 examiner would give this answer, out of 15"
            >
              <GraduationCap className="h-3.5 w-3.5 text-primary" />
              <span className="hidden 2xl:inline">Mark like an examiner</span>
              <span className="2xl:hidden">Mark /15</span>
            </button>
          )}
        </div>
        )}
      </div>

      {exam.session?.finished && (
        <EarlierAnswerBar
          onRestore={() => {
            replaceCode(exam.session?.previousCode ?? '');
            exam.dropEarlier();
          }}
          onDrop={exam.dropEarlier}
        />
      )}

      {/* ── Mobile tab switcher ──────────────────────── */}
      <div className={`${examOn ? 'hidden' : 'flex lg:hidden'} shrink-0 border-b border-border bg-surface`}>
        <button
          onClick={() => setMobileView('editor')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors ${
            mobileView === 'editor' ? 'text-light-text border-b-2 border-primary' : 'text-dark-text'
          }`}
        >
          <FileText className="h-3 w-3" />
          Editor
        </button>
        <button
          onClick={() => setMobileView('output')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors ${
            mobileView === 'output' ? 'text-light-text border-b-2 border-primary' : 'text-dark-text'
          }`}
        >
          <Terminal className="h-3 w-3" />
          Output
          {gradeResponse && (
            <span className={`text-[10px] font-mono font-semibold ${gradeResponse.passCount === gradeResponse.totalCount ? 'text-success' : 'text-warning'}`}>
              {gradeResponse.passCount}/{gradeResponse.totalCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Editor + Output split ────────────────────── */}
      <div ref={containerRef} className="flex-1 min-h-0 flex flex-col">
        {/* Editor */}
        <div
          className={mobileView === 'output' ? 'hidden lg:flex min-h-0 overflow-hidden' : 'flex min-h-0 overflow-hidden'}
          style={isDesktop && !examOn ? { flex: `0 0 ${splitPercent}%` } : { flex: '1' }}
        >
          <CodeMirrorEditor
            value={code}
            onChange={setCode}
            onCursorChange={(line) => { cursorLineRef.current = line; }}
            onRun={handleRun}
            onStop={stop}
            isRunning={busy}
            readOnly={isStepping}
            debugLine={debugLine}
            errorLine={examOn ? null : errorLine}
            errorFocusKey={errorFocusKey}
            breakpoints={breakpoints}
            onBreakpointToggle={examOn ? undefined : toggleBreakpoint}
            noSuggestions={examOn}
            ariaLabel="Practice Code Editor"
            jumpToLine={jumpToLine}
            onJumpToLineConsumed={() => setJumpToLine(null)}
            inlineError={examOn ? null : checkHelp === 'test' && syntaxFix ? syntaxFix : errorInfo}
            onFixApplied={(surface) => {
              if (checkHelp === 'test' && syntaxFix?.fix) {
                captureFixApplied(
                  {
                    hintId: syntaxFix.category,
                    fixId: syntaxFix.fix.id,
                    errorType: 'parse',
                    surface: surface === 'terminal' ? 'practice_results' : 'editor',
                  },
                  { feature: 'practice', questionId },
                );
                return;
              }
              noteFixApplied(surface);
            }}
            onErrorExample={() => noteErrorHelp('show_example')}
            onInlineErrorDismissed={dismissErrorInfo}
            actionsRef={actionsRef}
            onHistoryChange={onHistoryChange}
            // Its own undo history: Ctrl+Z must not bring the old answer into the exam.
            historyScope={examOn ? `${questionId}:exam` : questionId}
            applyFixKey={applyFixKey}
          />
        </div>

        {/* Drag handle - desktop only */}
        <div className={examOn ? 'hidden' : 'hidden lg:block shrink-0'}>
          <SplitDivider
            orientation="row"
            onDragStart={handleDragStart}
            onDoubleClick={() => {
              setSplitPercent(55);
              try { localStorage.setItem(SPLIT_PRACTICE_KEY, '55'); } catch { /* ignore */ }
            }}
            ariaLabel="Resize editor and output panels"
            ariaValueNow={Math.round(splitPercent)}
          />
        </div>

        {/* Output panel */}
        <div className={`min-h-0 flex-col overflow-hidden ${examOn ? 'hidden' : mobileView === 'editor' ? 'hidden lg:flex' : 'flex'} flex-1`}>
          {/* Tab bar */}
          <div className="h-8 bg-surface border-b border-border flex items-center justify-between px-2 shrink-0">
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setActiveTab('output')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-colors ${
                  activeTab === 'output'
                    ? 'bg-background text-light-text font-medium'
                    : 'text-dark-text hover:text-light-text hover:bg-background/50'
                }`}
              >
                <Terminal className="h-3 w-3" />
                Output
                {isRunning && !isStepping && (
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                )}
                {isStepping && <Bug className="h-3 w-3 text-warning" />}
              </button>
              <button
                onClick={() => setActiveTab('results')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-colors ${
                  activeTab === 'results'
                    ? 'bg-background text-light-text font-medium'
                    : 'text-dark-text hover:text-light-text hover:bg-background/50'
                }`}
              >
                <ClipboardCheck className="h-3 w-3" />
                Results
                {gradeResponse && (
                  <span className={`text-[10px] font-semibold ${
                    gradeResponse.passCount === gradeResponse.totalCount ? 'text-success' : 'text-dark-text'
                  }`}>
                    {gradeResponse.passCount}/{gradeResponse.totalCount}
                  </span>
                )}
                {isGrading && <span className="inline-block w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />}
              </button>
              <button
                onClick={() => setActiveTab('trace')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-colors ${
                  activeTab === 'trace'
                    ? 'bg-background text-light-text font-medium'
                    : 'text-dark-text hover:text-light-text hover:bg-background/50'
                }`}
              >
                <Table2 className="h-3 w-3" />
                Trace
                {traceRows.length > 0 && (
                  <span className="text-[10px] font-mono text-dark-text/60">{traceRows.length}</span>
                )}
              </button>
            </div>
            <div className="flex items-center gap-0.5">
              {activeTab === 'output' && (
                <button
                  onClick={clearEntries}
                  className="text-dark-text hover:text-light-text p-1 rounded hover:bg-background transition-colors"
                  title="Clear output"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <kbd className="hidden lg:inline text-[10px] text-dark-text bg-background px-1.5 py-0.5 rounded border border-border font-mono ml-1">
                {activeTab === 'results' ? 'Ctrl+Shift+Enter' : 'Ctrl+Enter'}
              </kbd>
            </div>
          </div>

          {/* Tab content */}
          {activeTab === 'output' ? (
            <div
              ref={scrollRef}
              className="flex-1 min-h-0 bg-background overflow-y-auto
                scrollbar-thin scrollbar-thumb-primary scrollbar-track-background scrollbar-thumb-rounded-full"
            >
              {renderTerminal()}
            </div>
          ) : activeTab === 'trace' ? (
            <div className="flex-1 min-h-0 bg-background overflow-auto
              scrollbar-thin scrollbar-thumb-primary scrollbar-track-background scrollbar-thumb-rounded-full">
              <TraceTable
                rows={traceRows}
                maxRows={maxTraceRows}
                isLive={isRunning || isStepping}
                program={traceProgram(runInfo, entries, code, 'practice')}
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 bg-background overflow-y-auto
              scrollbar-thin scrollbar-thumb-primary scrollbar-track-background scrollbar-thumb-rounded-full">
              <div className="flex min-h-full flex-col">
                {renderResults()}
                {/* Outside renderResults so a marking survives re-checks and shows before the first one. */}
                {examMarking && authStatus !== 'loading' && (
                  <div className={markFirst ? 'order-first px-3 pt-3' : 'px-3 pb-3'}>
                    <ExamMarkingPanel
                      questionId={questionId}
                      code={code}
                      signedIn={authStatus === 'authenticated'}
                      autoMark={pendingMark}
                      onAutoMarkHandled={clearPendingMark}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {examDialogs}

      {/* Reset confirm dialog */}
      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => setCode(resetTarget)}
        icon={<RotateCcw size={14} className="text-warning shrink-0" />}
        title={mode === 'scratch' ? 'Clear all code?' : 'Reset to starter code?'}
        message={
          mode === 'scratch'
            ? 'Your current code will be cleared to an empty editor.'
            : 'Your current code will be replaced with the starter template.'
        }
        confirmLabel={mode === 'scratch' ? 'Clear' : 'Reset'}
      />

      {/* Grade auth sheet — Medium/Hard, signed out */}
      {sheetOpen && (
        <GradeAuthSheet
          questionId={questionId}
          onClose={() => setSheetOpen(false)}
          onFlushBeforeOAuth={() => {
            try { localStorage.setItem(STORAGE_KEY(questionId), code); } catch { /* full */ }
          }}
          onAuthenticated={async () => {
            await updateSession();
            setSheetOpen(false);
            handleGrade();
          }}
        />
      )}
    </div>
  );

  /* ── Terminal tab content ───────────────────────────── */
  function renderTerminal() {
    // Empty state
    if (!isRunning && entries.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-3 text-dark-text select-none p-4">
          <Terminal className="h-8 w-8 text-dark-text/20" />
          <div className="text-center space-y-1">
            <div className="text-xs text-dark-text/50">
              Press <kbd>Ctrl+Enter</kbd> to run your code
            </div>
            <div className="text-xs text-dark-text/30">
              or <kbd>Ctrl+Shift+Enter</kbd> to check
            </div>
          </div>
          {preloadedFileNames && preloadedFileNames.length > 0 && (
            <div className="flex items-center gap-1.5 text-[10px] text-info/70 bg-info/5 border border-info/20 rounded px-2.5 py-1.5 max-w-xs text-center">
              <FileText size={11} className="shrink-0" />
              <span>
                <strong className="font-semibold">{preloadedFileNames.join(', ')}</strong>
                {' '}pre-loaded during grading — not available in local runs
              </span>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        className="p-3 font-mono"
        style={{
          fontSize: 'var(--editor-font-size)',
          fontFamily: 'var(--editor-font-family)',
          letterSpacing: 'var(--editor-letter-spacing)',
        }}
      >
        {/* Debug variables */}
        {isStepping && debugVariables.length > 0 && (
          <div className="mb-3 pb-2 border-b border-border/30">
            <div className="flex items-center gap-1.5 text-xs text-warning mb-1.5">
              <Bug className="h-3 w-3" />
              <span className="font-semibold">Variables</span>
            </div>
            <div className="space-y-0.5">
              {debugVariables.map((v) => (
                <div key={v.name} className="flex gap-2 text-xs">
                  <span className="text-light-text">{v.name}</span>
                  <span className="text-dark-text">=</span>
                  <span className="text-info">
                    {v.type === 'STRING' ? `"${v.value}"` : v.type === 'CHAR' ? `'${v.value}'` : v.value}
                  </span>
                  <span className="text-dark-text/40 text-[10px]">{v.type}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Output entries */}
        {entries.map((entry, i) => {
          if (entry.kind === 'output') {
            return (
              <div key={i} className="terminal-line flex gap-2 whitespace-pre-wrap">
                <ChevronRight size={14} className="text-primary/40 shrink-0 mt-0.5" />
                <span className="text-light-text">{entry.text}</span>
              </div>
            );
          }
          if (entry.kind === 'error') {
            const lineMatch = entry.text.match(/^Line (\d+)/);
            const errLine = lineMatch ? parseInt(lineMatch[1], 10) : null;
            return (
              <div
                key={i}
                className={`terminal-line flex gap-2 whitespace-pre-wrap py-0.5 ${errLine ? 'cursor-pointer hover:opacity-75 transition-opacity' : ''}`}
                onClick={errLine ? () => { setJumpToLine(errLine); setMobileView('editor'); } : undefined}
                title={errLine ? `Click to jump to line ${errLine}` : undefined}
              >
                <span className="text-error shrink-0 font-bold">!</span>
                <span className="text-error">{entry.text}</span>
              </div>
            );
          }
          if (entry.kind === 'notice') {
            return (
              <div key={i} className="terminal-line flex gap-2 whitespace-pre-wrap py-0.5 text-warning">
                <Lightbulb size={14} className="shrink-0 mt-0.5" aria-label="Tip" />
                <span>{entry.text}</span>
              </div>
            );
          }
          if (entry.kind === 'input') {
            if (entry.submitted) {
              return (
                <div key={i} className="terminal-line flex gap-2 whitespace-pre-wrap">
                  <span className="text-info/50 shrink-0">&larr;</span>
                  <span className="text-dark-text/70">{entry.variableName}:</span>
                  <span className="text-info">{entry.value}</span>
                </div>
              );
            }
            return (
              <TerminalInput
                key={i}
                variableName={entry.variableName}
                prompt={entry.prompt}
                onSubmit={provideInput}
                requestKey={i}
              />
            );
          }
          return null;
        })}

        {/* Status indicators */}
        {isStepping && entries.length === 0 && (
          <div className="flex items-center gap-2 text-warning">
            <Bug size={14} />
            <span>Debugging: use Step or Continue</span>
          </div>
        )}
        {isRunning && !isStepping && !waitingForInput && entries.length === 0 && (
          <div className="terminal-line flex items-center gap-2 text-primary">
            <span className="flex items-end gap-1">
              <span className="exec-dot inline-block w-1.5 h-1.5 rounded-full bg-primary" style={{ animationDelay: '0ms' }} />
              <span className="exec-dot inline-block w-1.5 h-1.5 rounded-full bg-primary" style={{ animationDelay: '150ms' }} />
              <span className="exec-dot inline-block w-1.5 h-1.5 rounded-full bg-primary" style={{ animationDelay: '300ms' }} />
            </span>
            <span>Running&hellip;</span>
          </div>
        )}
        {!isRunning && <RunStatusLine runInfo={runInfo} hadError={entries.some((e) => e.kind === 'error')} />}
        {showRunCheckNudge && (
          <div className="mt-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 font-sans">
            <span className="text-xs text-light-text">
              Looks like it ran cleanly — ready to grade against all test cases?
            </span>
            <button
              type="button"
              onClick={() => {
                captureEvent('practice_run_check_nudge_clicked', { question_id: questionId });
                void attemptGrade();
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary hover:bg-primary/90 transition-colors"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Check My Answer
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ── Results tab content ────────────────────────────── */
  function renderResults() {
    if (isGrading) {
      return (
        <div className="p-3 space-y-2 animate-pulse">
          <div className="rounded-lg border border-border p-3">
            <div className="h-5 bg-surface rounded w-10 mx-auto mb-1.5" />
            <div className="h-3 bg-surface rounded w-24 mx-auto" />
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded border border-border p-3">
              <div className="flex items-center gap-2 mb-1">
                <div className="h-3.5 w-3.5 rounded-full bg-surface shrink-0" />
                <div className="h-3 bg-surface rounded w-28" />
                <div className="ml-auto h-3 bg-surface rounded w-10" />
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (gradingError) {
      return (
        <div className="p-4">
          <div className="rounded border border-error/30 bg-error/10 p-3 text-xs text-error flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {gradingError}
          </div>
        </div>
      );
    }

    if (!gradeResponse) {
      return (
        <div className="flex-1 min-h-[9rem] flex flex-col items-center justify-center gap-3 text-dark-text select-none p-4">
          <ClipboardCheck className="h-8 w-8 text-dark-text/20" />
          <div className="text-center space-y-1">
            <div className="text-xs text-dark-text/50">
              Click <strong>Check My Answer</strong> or press <kbd>Ctrl+Shift+Enter</kbd>
            </div>
            <div className="text-xs text-dark-text/30">
              Your code will be tested against all test cases, including hidden ones.
            </div>
          </div>
        </div>
      );
    }

    const { results, passCount, totalCount } = gradeResponse;
    const allPassed = passCount === totalCount;
    const visibleResults = showFailuresOnly ? results.filter((r) => !r.passed) : results;
    const firstFail = results.find((r) => !r.passed);
    // Hidden tests get no per-test sentence, so they don't count as explained.
    const explained =
      checkHelp === 'test' && !!firstFail &&
      (firstFail.error?.kind === 'parse' || results.some((r) => !r.passed && !r.error && !r.hidden));

    return (
      <div className="p-3 space-y-2">
        {/* Summary banner */}
        <div className={`rounded-lg border p-3 text-center ${
          allPassed
            ? 'border-success/30 bg-success/10 text-success'
            : 'border-error/30 bg-error/10 text-error'
        }`}>
          <div className="text-lg font-bold">{passCount}/{totalCount}</div>
          <div className="text-xs">{allPassed ? 'All tests passed!' : 'Some tests failed'}</div>
          {!allPassed && !explained && (
            <div className="text-[10px] text-dark-text mt-1.5 flex items-center justify-center gap-1">
              <Lightbulb size={10} className="text-warning" />
              Stuck? Check the <strong className="text-light-text">Hints</strong> in the sidebar.
            </div>
          )}
          {allPassed && (
            <div className="text-[10px] text-dark-text mt-1.5 flex items-center justify-center gap-1">
              <BookOpen size={10} className="text-primary" />
              Compare with the <strong className="text-light-text">Model Solution</strong> in the sidebar.
            </div>
          )}
          {allPassed && streakDays > 0 && (
            <div className="text-[11px] text-warning mt-1.5 flex items-center justify-center gap-1 font-medium">
              <Flame size={11} aria-hidden="true" />
              {streakDays}-day streak
            </div>
          )}
          {allPassed && (
            <Link
              href="/practice?from=solved"
              onClick={() =>
                captureEvent('practice_next_clicked', { question_id: questionId, streak: streakDays })
              }
              className="mt-2 inline-flex items-center gap-1 rounded-md border border-success/40 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success hover:bg-success/20 transition-colors"
            >
              Next question
              <ArrowRight size={11} aria-hidden="true" />
            </Link>
          )}
          {allPassed && (
            <div className="mt-2">
              <PracticePassOffer questionId={questionId} />
            </div>
          )}
        </div>

        {checkHelp === 'test' && results.some((r) => !r.passed && r.error?.kind === 'parse') && (
          <div className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs">
            <p className="text-light-text leading-snug">
              {results.find((r) => !r.passed && r.error?.kind === 'parse')?.error?.hint
                ?? 'This program does not run yet, so the tests have not started.'}
            </p>
            {syntaxFix?.fix && (
              <button
                type="button"
                onClick={() => setApplyFixKey((key) => key + 1)}
                className="mt-2 inline-flex items-center rounded-md border border-primary/40 bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/25 transition-colors"
              >
                Fix it
              </button>
            )}
          </div>
        )}

        {/* Save-score nudge for anonymous students (Easy grades without sign-in) */}
        {authStatus !== 'authenticated' && (
          <div className="text-center text-[11px] text-dark-text">
            <Link
              href={authHref('signup', `/practice/${questionId}`)}
              className="text-primary hover:text-primary-hover transition-colors underline underline-offset-2"
            >
              Save this score
            </Link>{' '}
            to a free account to track your progress.
          </div>
        )}

        {/* Filter toggle */}
        {!allPassed && results.some((r) => r.passed) && (
          <button
            onClick={() => setShowFailuresOnly((v) => !v)}
            className={`text-[10px] px-2 py-1 rounded border transition-colors font-mono ${
              showFailuresOnly
                ? 'border-error/40 bg-error/10 text-error'
                : 'border-border text-dark-text hover:border-error/30 hover:text-error'
            }`}
          >
            {showFailuresOnly ? `Showing ${visibleResults.length} failure${visibleResults.length !== 1 ? 's' : ''}` : 'Show failures only'}
          </button>
        )}

        {/* Individual results */}
        {visibleResults.map((r, i) => (
          <div
            key={r.testCaseId}
            className={`rounded border p-3 text-xs ${
              r.passed
                ? 'border-success/30 bg-success/5'
                : 'border-error/30 bg-error/5'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              {r.passed ? (
                <CheckCircle className="h-3.5 w-3.5 text-success shrink-0" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-error shrink-0" />
              )}
              <span className="font-medium text-light-text">
                {r.hidden ? (
                  <span className="flex items-center gap-1">
                    <EyeOff className="h-3 w-3 text-dark-text" />
                    Hidden Test {i + 1}
                  </span>
                ) : (
                  <>Test {i + 1}{r.description ? `: ${r.description}` : ''}</>
                )}
              </span>
              {r.executionMs > 0 && (
                <span className="ml-auto flex items-center gap-1 text-dark-text">
                  <Clock className="h-3 w-3" />
                  {r.executionMs}ms
                </span>
              )}
            </div>

            {/* Error details */}
            {!r.passed && r.error && (
              <div className="mt-1.5 rounded bg-background/50 px-2.5 py-2 border border-error/20">
                <div className="flex items-center gap-1.5 text-error font-semibold mb-0.5">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {errorLabel(r.error.kind)}
                </div>
                <div className="text-light-text/70 font-mono">{errorHint(r.error)}</div>
              </div>
            )}

            {/* Expected vs Got (visible tests only) */}
            {!r.passed && !r.error && !r.hidden && (
              <div className="mt-2 font-mono text-xs space-y-1.5">
                {r.inputs && r.inputs.length > 0 && (
                  <div className="px-2 py-1 rounded bg-info/5 border border-info/20">
                    <span className="text-dark-text/60">Input: </span>
                    <span className="text-info">{r.inputs.join(', ')}</span>
                  </div>
                )}
                {checkHelp === 'test' && (
                  <p className="font-sans text-[11px] leading-snug text-light-text">
                    {diagnoseOutput(r.expectedOutput ?? '', r.actualOutput ?? '').sentence}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded border border-success/30 bg-success/5 overflow-hidden">
                    <div className="px-2 py-1 border-b border-success/20 text-[9px] font-semibold text-success/70 uppercase tracking-wider">Expected</div>
                    <pre className="px-2 py-1.5 text-success whitespace-pre-wrap break-all">{r.expectedOutput || '(empty)'}</pre>
                  </div>
                  <div className="rounded border border-error/30 bg-error/5 overflow-hidden">
                    <div className="px-2 py-1 border-b border-error/20 text-[9px] font-semibold text-error/70 uppercase tracking-wider">Your Output</div>
                    <pre className="px-2 py-1.5 text-error whitespace-pre-wrap break-all">{r.actualOutput || '(empty)'}</pre>
                  </div>
                </div>
              </div>
            )}

            {/* Hidden test: no details */}
            {!r.passed && !r.error && r.hidden && (
              <div className="mt-1 text-dark-text/60 italic">
                Hidden test \u2014 inputs and expected output are not shown.
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }
}
