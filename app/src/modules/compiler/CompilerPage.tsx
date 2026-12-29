'use client';

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  FileText,
  PanelLeftOpen,
  PanelRightOpen,
  PanelTopOpen,
  PanelBottomOpen,
  PencilLine,
  Target,
  Undo2,
  Workflow,
  X,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { usePostHog } from 'posthog-js/react';
import CodeInput, { type EditorTab, type CursorPosition } from './codeInput';
import { useRegisterCommands } from '@/shared/ui/CommandPalette';
import OutputDisplay from './outputDisplay';
import SplitDivider from '@/shared/ui/SplitDivider';
import type { PythonConversion } from '@/modules/interpreter/converters/pythonConverter';
import type { FlowchartConversion } from '@/modules/interpreter/converters/flowchartConverter';
import { FLOWCHART_IMPORT_KEY } from '@/modules/flowchart/constants';
import { formatPseudocode } from '@/modules/interpreter/formatter';
import Footer from '@/modules/compiler/footer';
import OnboardingTour from '@/modules/onboarding/OnboardingTour';
import { canShowPrompt, closePrompt, isPhoneViewport, openPrompt } from '@/shared/lib/promptGate';
import FeedbackSurvey, { shouldShowFeedbackSurvey } from '@/modules/feedback/FeedbackSurvey';
import { useInterpreter } from '@/modules/interpreter/useInterpreter';
import { captureEvent } from '@/modules/interpreter/analytics';
import { toast } from 'sonner';
import {
  AUTOSAVE_KEY,
  BUG_REPORT_OUTPUT_KEY,
  SPLIT_COMPILER_KEY,
  SPLIT_COMPILER_COLLAPSED_KEY,
} from './constants';
import { FILE_PREFIX, FILES_CHANGED_EVENT } from '@/modules/interpreter/storage';
import { AUTOSAVE_DELAY, CLOUD_AUTOSAVE_DELAY, loadSplitPercent } from '@/shared/lib/persist';
import { ONBOARDING_KEY } from '@/modules/onboarding/constants';
import { formatOutputEntries } from '@/modules/compiler/formatOutputEntries';
import { LEARN_FIRST_START_FLAG, START_CARD_FLAG } from '@/modules/telemetry/experiments';
import SaveProgramSheet from './SaveProgramSheet';
import { shouldOfferSessionPass } from '@/modules/billing/paddle/passes';
import { offerReturnPass } from '@/modules/onboarding/returnPassToast';
import { suggestPlaygroundPractice } from '@/modules/practice/playgroundPractice';
import { EditorQuestionOffer, EditorQuestionPanel } from '@/modules/practice/editorQuestion/EditorQuestionPanel';
import { inEditorQuestionTest, useEditorQuestion } from '@/modules/practice/editorQuestion/useEditorQuestion';
import MistakeReviewCard from '@/modules/practice/mistakeReview/MistakeReviewCard';
import { useMistakeReview } from '@/modules/practice/mistakeReview/useMistakeReview';
import { startTracePractice } from './TraceTable';
import { buildTraceQuiz } from './traceQuiz';
import { traceProgram } from './tracePracticeDraft';
import LearnFirstStart, { LEARN_FIRST_SEEN_KEY } from '@/modules/learn/LearnFirstStart';
import { loadProgress } from '@/modules/learn/progress';
import { takeHandedOffProgram } from '@/modules/learn/programHandoff';
import {
  forceSavePromptFromUrl,
  hasShownSavePrompt,
  markSavePromptShown,
} from './savePrompt';
import { fetchPlaygroundSnapshot, putPlaygroundSnapshot, saveLocalPlayground } from './playgroundSnapshot';

const FEEDBACK_RUN_THRESHOLD = 2;
/** Clicks on Stop this soon after Run are the tail of a double-click. */
const DOUBLE_CLICK_GUARD_MS = 600;
const SAVE_SHEET_DELAY_MS = 1500;
const FEEDBACK_RUN_LS_KEY = 'compiler_run_count';

function loadInitialCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('code');
    if (shared) {
      window.history.replaceState({}, '', window.location.pathname);
      return decodeURIComponent(atob(shared));
    }
  } catch {
    /* invalid shared code — ignore */
  }

  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved !== null) return saved;
    // First-time visitor — show a hello world starter
    const isFirstVisit = !localStorage.getItem(ONBOARDING_KEY);
    if (isFirstVisit) return [
      '// Welcome! Press Run (or Ctrl+Enter) to execute this code.',
      '',
      'DECLARE name : STRING',
      'DECLARE age  : INTEGER',
      '',
      'OUTPUT "What is your name? "',
      'INPUT name',
      '',
      'OUTPUT "How old are you? "',
      'INPUT age',
      '',
      'OUTPUT "Hello, " & name & "!"',
      '',
      'IF age < 18 THEN',
      '   OUTPUT "You are a student."',
      '   ELSE',
      '  OUTPUT "You are an adult."',
      'ENDIF',
    ].join('\n');
    return '';
  } catch {
    return '';
  }
}

const SAVE_PROMPT_PENDING_TOAST_KEY = 'save_prompt_just_authed';

/** How long to wait for PostHog flags before a first visit falls back to the normal tour. */
const LEARN_FIRST_FLAG_TIMEOUT_MS = 1500;

/**
 * Brand-new visitor: nothing typed or saved here, never finished the tour,
 * no Learn progress, and not arriving on a shared-code link.
 */
function isFirstPlaygroundVisit(openedSharedCode: boolean): boolean {
  if (openedSharedCode) return false;
  try {
    if (localStorage.getItem(AUTOSAVE_KEY) !== null) return false;
    if (localStorage.getItem(ONBOARDING_KEY)) return false;
    if (localStorage.getItem(LEARN_FIRST_SEEN_KEY)) return false;
    return Object.keys(loadProgress()).length === 0;
  } catch {
    return false;
  }
}

const CompilerPage: React.FC = () => {
  const { data: session, status: authStatus, update: updateSession } = useSession();
  const ph = usePostHog();
  const savedCode = useRef('');
  const [tabs, setTabs] = useState<EditorTab[]>([{ id: 'main', name: 'main.pseudo', content: '' }]);
  const [activeTabId, setActiveTabId] = useState('main');
  const [isRunning, setIsRunning] = useState(false);
  const [cursor, setCursor] = useState<CursorPosition | undefined>();
  const [showFeedback, setShowFeedback] = useState(false);
  const feedbackShownRef = useRef(false);
  const [jumpToLine, setJumpToLine] = useState<number | null>(null);
  // Bumped by the terminal's Fix button; the editor applies the fix.
  const [applyFixKey, setApplyFixKey] = useState(0);
  const [outputTab, setOutputTab] = useState<'terminal' | 'trace' | 'python' | 'flowchart'>('terminal');
  const [saveSheetOpen, setSaveSheetOpen] = useState(false);
  // `learn-first-start` experiment: `pending` until we know whether this is a
  // first visit in the test arm; the tour waits so the two never overlap.
  const [learnFirst, setLearnFirst] = useState<'pending' | 'show' | 'off'>('pending');
  const [oneScreenStart, setOneScreenStart] = useState(false);
  const hadLocalOnMount = useRef(false);
  const skipCloudHydrate = useRef(false);
  const hydratedRef = useRef(false);
  const snapshotUserId = authStatus === 'authenticated' ? session?.user?.id : undefined;

  const {
    entries,
    runInfo,
    isRunning: interpreterRunning,
    waitingForInput,
    isStepping,
    debugLine,
    debugVariables,
    debugCursor,
    debugStepCount,
    errorLine,
    errorFocusKey,
    errorInfo,
    noteFixApplied,
    noteErrorHelp,
    dismissErrorInfo,
    lastRunHadNotice,
    breakpoints,
    traceRows,
    maxTraceRows,
    run,
    debugRun,
    step,
    stepBack,
    continueExecution,
    provideInput,
    stop,
    clearEntries,
    toggleBreakpoint,
  } = useInterpreter({ feature: 'playground' });

  // A program sent over from a lesson. In a ref because taking it clears it, and
  // React runs mount effects twice in development.
  const handedOff = useRef<ReturnType<typeof takeHandedOffProgram>>(null);
  const [cameWithProgram, setCameWithProgram] = useState(false);

  // Load initial code on mount (client-only)
  useEffect(() => {
    handedOff.current ??= takeHandedOffProgram();
    try {
      const params = new URLSearchParams(window.location.search);
      skipCloudHydrate.current = Boolean(params.get('code'));
      hadLocalOnMount.current = localStorage.getItem(AUTOSAVE_KEY) !== null;
    } catch {
      /* ignore */
    }
    const code = loadInitialCode();
    savedCode.current = code;
    const sent = handedOff.current;
    setTabs([
      { id: 'main', name: 'main.pseudo', content: code },
      ...(sent ? [{ id: `file:${sent.name}`, name: sent.name, content: sent.content }] : []),
    ]);
    if (sent) {
      setActiveTabId(`file:${sent.name}`);
      setCameWithProgram(true);
    }
    hydratedRef.current = true;
    // Dev shortcut: ?survey=1 forces the feedback survey open immediately
    if (new URLSearchParams(window.location.search).get('survey') === '1') {
      setTimeout(() => setShowFeedback(true), 500);
    }
    if (new URLSearchParams(window.location.search).get('save_prompt') === '1') {
      setSaveSheetOpen(true);
    }
  }, []);

  // Bucket only brand-new visitors into `learn-first-start` (the flag is read
  // once, so exposure is counted only for people who could see the card). If
  // flags are slow, fall back to the normal tour and never read the flag.
  // (The load effect above has already stripped `?code` from the URL, so the
  // shared-link check uses what it recorded.)
  useEffect(() => {
    if (!isFirstPlaygroundVisit(skipCloudHydrate.current) || !ph) {
      setLearnFirst('off');
      return;
    }
    let settled = false;
    const decide = () => {
      if (settled) return;
      let value: unknown = null;
      try {
        value = ph.getFeatureFlag(LEARN_FIRST_START_FLAG);
      } catch {
        /* PostHog may be uninitialized */
      }
      if (value === undefined) return; // flags not loaded yet
      settled = true;
      // Read only for people about to see the card, so they are the only ones exposed.
      if (value === 'test') setOneScreenStart(ph.getFeatureFlag(START_CARD_FLAG) === 'test');
      setLearnFirst(value === 'test' ? 'show' : 'off');
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      setLearnFirst('off');
    }, LEARN_FIRST_FLAG_TIMEOUT_MS);
    decide();
    const unsubscribe = ph.onFeatureFlags(decide);
    return () => {
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, [ph]);

  // Hydrate from the account snapshot on a new device; otherwise push this
  // browser's autosave up so "Save this program" is a real cloud copy.
  useEffect(() => {
    if (!snapshotUserId) return;
    let cancelled = false;
    (async () => {
      try {
        if (!skipCloudHydrate.current && !hadLocalOnMount.current) {
          const cloud = await fetchPlaygroundSnapshot();
          if (cancelled) return;
          if (cloud != null) {
            savedCode.current = cloud;
            setTabs((prev) => [{ id: 'main', name: 'main.pseudo', content: cloud }, ...prev.filter((t) => t.id !== 'main')]);
            try { saveLocalPlayground(cloud, snapshotUserId); } catch { /* ignore */ }
            hadLocalOnMount.current = true;
            return;
          }
        }
        const local = localStorage.getItem(AUTOSAVE_KEY);
        if (local == null || !(await putPlaygroundSnapshot(snapshotUserId, local)) || cancelled) return;
        try {
          if (sessionStorage.getItem(SAVE_PROMPT_PENDING_TOAST_KEY)) {
            sessionStorage.removeItem(SAVE_PROMPT_PENDING_TOAST_KEY);
            toast.success('Program saved to your account');
          }
        } catch { /* ignore */ }
      } catch {
        /* ignore */
      }
    })();
    return () => { cancelled = true; };
  }, [snapshotUserId]);

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    setSaveSheetOpen(false);
    closePrompt('save_program');
  }, [authStatus]);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  // Pseudocode → Python is converted on an explicit action (opening the Python
  // tab or the Convert button), never live as the student types. We keep the
  // snapshot plus the source it came from so we can flag it as stale after edits.
  const [pythonConversion, setPythonConversion] = useState<PythonConversion & { source: string }>({
    code: '',
    errors: [],
    source: '',
  });

  // The converters are loaded on first use; most visitors never open these tabs.
  const convertToPythonNow = useCallback(() => {
    const source = activeTab.content;
    void import('@/modules/interpreter/converters/pythonConverter').then(({ convertToPython }) => {
      setPythonConversion({ ...convertToPython(source), source });
    });
  }, [activeTab.content]);

  // Pseudocode → flowchart follows the same on-demand model as the Python view.
  const [flowchartConversion, setFlowchartConversion] = useState<FlowchartConversion & { source: string }>({
    nodes: [],
    edges: [],
    notes: [],
    errors: [],
    source: '',
  });

  const convertToFlowchartNow = useCallback(() => {
    const source = activeTab.content;
    void import('@/modules/interpreter/converters/flowchartConverter').then(({ convertToFlowchart }) => {
      setFlowchartConversion({ ...convertToFlowchart(source), source });
    });
  }, [activeTab.content]);

  const handleOutputTabChange = useCallback(
    (tab: 'terminal' | 'trace' | 'python' | 'flowchart') => {
      if (tab === 'python') convertToPythonNow();
      if (tab === 'flowchart') convertToFlowchartNow();
      setOutputTab(tab);
    },
    [convertToPythonNow, convertToFlowchartNow],
  );

  const pythonStale = outputTab === 'python' && pythonConversion.source !== activeTab.content;
  const flowchartStale = outputTab === 'flowchart' && flowchartConversion.source !== activeTab.content;

  // Sync running state for footer
  useEffect(() => {
    setIsRunning(interpreterRunning);
  }, [interpreterRunning]);

  // Keep a session-only snapshot so the global bug-report modal can attach the
  // exact terminal context without coupling itself to the compiler component.
  useEffect(() => {
    try {
      const output = formatOutputEntries(entries);
      if (output.trim()) sessionStorage.setItem(BUG_REPORT_OUTPUT_KEY, output);
      else sessionStorage.removeItem(BUG_REPORT_OUTPUT_KEY);
    } catch {
      /* ignore unavailable/full storage */
    }
  }, [entries]);

  // The INPUT field lives in the Terminal tab. If the student is watching the
  // Trace table when the program asks for input, pull them back to the Terminal
  // so they can actually type their answer. Fire only on the false→true edge so
  // we don't fight a student who deliberately flips to Trace while paused.
  const outputTabRef = useRef(outputTab);
  useEffect(() => { outputTabRef.current = outputTab; }, [outputTab]);
  useEffect(() => {
    if (waitingForInput && outputTabRef.current !== 'terminal') {
      setOutputTab('terminal');
      toast.info('Input needed — switched to the Terminal tab');
    }
  }, [waitingForInput]);

  // Derived, not synced in an effect: a setState after every keystroke left a
  // render pending, and while typing those piled up into React #185.
  const lineCount = useMemo(() => activeTab.content.split('\n').length, [activeTab.content]);

  // Auto-save the main scratch file with a debounce. Files opened from the
  // virtual filesystem are persisted immediately in handleCodeChange so a
  // stale open tab cannot overwrite fresh WRITEFILE output on this timer.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cloudSaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mainTabContent = tabs.find((tab) => tab.id === 'main')?.content ?? '';
  useEffect(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = undefined;
      try {
        saveLocalPlayground(mainTabContent);
      } catch {
        toast.error('Autosave failed: Storage full?');
      }
    }, AUTOSAVE_DELAY);
    return () => clearTimeout(saveTimer.current);
  }, [mainTabContent]);

  useEffect(() => {
    clearTimeout(cloudSaveTimer.current);
    if (!hydratedRef.current || !snapshotUserId) return;
    cloudSaveTimer.current = setTimeout(() => {
      void putPlaygroundSnapshot(snapshotUserId, mainTabContent);
    }, CLOUD_AUTOSAVE_DELAY);
    return () => clearTimeout(cloudSaveTimer.current);
  }, [mainTabContent, snapshotUserId]);

  useEffect(() => {
    const flushCloud = () => {
      if (hydratedRef.current && snapshotUserId) {
        if (saveTimer.current !== undefined) {
          clearTimeout(saveTimer.current);
          saveTimer.current = undefined;
          try { saveLocalPlayground(mainTabContent); } catch { /* still try the cloud */ }
        }
        void putPlaygroundSnapshot(snapshotUserId, mainTabContent);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushCloud();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushCloud);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushCloud);
    };
  }, [mainTabContent, snapshotUserId]);

  // Keep file editor tabs in sync with WRITEFILE/PUTRECORD and editor saves.
  // This prevents an open, stale tab from later restoring old
  // content over an interpreter write.
  useEffect(() => {
    const handleFilesChanged = (event: Event) => {
      const changedFiles = (event as CustomEvent<{ files?: string[] }>).detail?.files;
      if (!changedFiles?.length) return;
      const changed = new Set(changedFiles);

      setTabs((prev) => {
        let didChange = false;
        const next = prev.map((tab) => {
          if (!tab.id.startsWith('file:') || !changed.has(tab.name)) return tab;
          const latest = localStorage.getItem(FILE_PREFIX + tab.name);
          if (latest === null || latest === tab.content) return tab;
          didChange = true;
          return { ...tab, content: latest };
        });
        return didChange ? next : prev;
      });
    };

    window.addEventListener(FILES_CHANGED_EVENT, handleFilesChanged);
    return () => window.removeEventListener(FILES_CHANGED_EVENT, handleFilesChanged);
  }, []);

  // Resizable split pane (persisted; loaded post-mount to avoid SSR mismatch).
  // Dragging past the clamp zone snaps the pane shut, leaving a slim rail
  // that reopens it at its previous size.
  const COLLAPSE_SNAP = 10; // % from either edge where the pane snaps closed
  const [splitPercent, setSplitPercent] = useState(50);
  const [collapsed, setCollapsed] = useState<'editor' | 'output' | null>(null);
  const splitPercentRef = useRef(splitPercent);
  const collapsedRef = useRef(collapsed);
  useEffect(() => { splitPercentRef.current = splitPercent; }, [splitPercent]);
  useEffect(() => { collapsedRef.current = collapsed; }, [collapsed]);
  useEffect(() => {
    setSplitPercent(loadSplitPercent(SPLIT_COMPILER_KEY, 50, 20, 80));
    try {
      const c = localStorage.getItem(SPLIT_COMPILER_COLLAPSED_KEY);
      if (c === 'editor' || c === 'output') setCollapsed(c);
    } catch { /* ignore */ }
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const persistSplit = useCallback(() => {
    try {
      localStorage.setItem(SPLIT_COMPILER_KEY, String(splitPercentRef.current));
      const c = collapsedRef.current;
      if (c) localStorage.setItem(SPLIT_COMPILER_COLLAPSED_KEY, c);
      else localStorage.removeItem(SPLIT_COMPILER_COLLAPSED_KEY);
    } catch { /* ignore */ }
  }, []);

  const handleDragStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    dragging.current = true;

    const onMove = (ev: MouseEvent | TouchEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const isLg = window.innerWidth >= 1024;
      const clientPos = 'touches' in ev ? ev.touches[0] : ev;
      let pct: number;
      if (isLg) {
        pct = ((clientPos.clientX - rect.left) / rect.width) * 100;
      } else {
        pct = ((clientPos.clientY - rect.top) / rect.height) * 100;
      }
      // Magnetic collapse: the pane resists below 20%, then snaps shut.
      if (pct < COLLAPSE_SNAP) {
        setCollapsed('editor');
        return;
      }
      if (pct > 100 - COLLAPSE_SNAP) {
        setCollapsed('output');
        return;
      }
      setCollapsed(null);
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
      persistSplit();
    };

    document.body.style.cursor = window.innerWidth >= 1024 ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onMove);
    document.addEventListener('touchend', onEnd);
    // Snapping the pane shut unmounts the divider mid-drag, so the browser
    // fires touchcancel instead of touchend. Without this the drag never ends
    // and the next scroll re-expands the collapsed pane.
    document.addEventListener('touchcancel', onEnd);
  }, [persistSplit]);

  const setSplit = useCallback((pct: number, coll: 'editor' | 'output' | null) => {
    splitPercentRef.current = pct;
    collapsedRef.current = coll;
    setSplitPercent(pct);
    setCollapsed(coll);
    persistSplit();
  }, [persistSplit]);

  const reopenPane = useCallback(() => {
    setSplit(splitPercentRef.current, null);
  }, [setSplit]);

  const resetSplit = useCallback(() => {
    setSplit(50, null);
  }, [setSplit]);

  // Keyboard resizing on the divider: arrows nudge, Home/End collapse, Enter resets.
  const handleDividerKeyDown = useCallback((e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 4;
    const nudge = (delta: number) =>
      setSplit(Math.max(20, Math.min(80, splitPercentRef.current + delta)), null);
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        nudge(-step);
        break;
      case 'ArrowRight':
      case 'ArrowDown':
        nudge(step);
        break;
      case 'Home':
        setSplit(splitPercentRef.current, 'editor');
        break;
      case 'End':
        setSplit(splitPercentRef.current, 'output');
        break;
      case 'Enter':
        resetSplit();
        break;
      default:
        return;
    }
    e.preventDefault();
  }, [setSplit, resetSplit]);

  const handleCodeChange = useCallback(
    (newCode: string) => {
      setTabs((prev) => prev.map((t) => (t.id === activeTabId ? { ...t, content: newCode } : t)));

      if (activeTabId.startsWith('file:')) {
        const fileName = activeTabId.slice('file:'.length);
        try {
          localStorage.setItem(FILE_PREFIX + fileName, newCode);
          window.dispatchEvent(
            new CustomEvent(FILES_CHANGED_EVENT, { detail: { files: [fileName] } }),
          );
        } catch {
          toast.error('Autosave failed: Storage full?');
        }
      }
    },
    [activeTabId]
  );

  const handleFormat = useCallback(() => {
    captureEvent('ui_action', { action: 'format', surface: 'playground' });
    handleCodeChange(formatPseudocode(activeTab.content));
  }, [handleCodeChange, activeTab.content]);

  const handleExampleSelect = useCallback((exampleCode: string) => {
    captureEvent('ui_action', { action: 'example_select', surface: 'playground' });
    setTabs((prev) => prev.map((t) => (t.id === 'main' ? { ...t, content: exampleCode } : t)));
    setActiveTabId('main');
  }, []);

  const handleOpenFile = useCallback((fileName: string, content: string) => {
    const tabId = `file:${fileName}`;
    setTabs((prev) => {
      const existing = prev.find((t) => t.id === tabId);
      if (existing) {
        return prev.map((t) => (t.id === tabId ? { ...t, content } : t));
      }
      return [...prev, { id: tabId, name: fileName, content }];
    });
    setActiveTabId(tabId);
  }, []);

  const editorQuestion = useEditorQuestion(handleOpenFile);
  const mistakeReview = useMistakeReview(
    learnFirst === 'off' && authStatus !== 'loading' && session?.user?.role !== 'TEACHER',
  );
  const onQuestionTab = editorQuestion.tabId !== null && activeTabId === editorQuestion.tabId;

  const handleCloseTab = useCallback(
    (tabId: string) => {
      if (tabId === 'main') return;
      const closedIndex = tabs.findIndex((tab) => tab.id === tabId);
      if (closedIndex === -1) return;

      const closed = tabs[closedIndex];
      const newTabs = tabs.filter((tab) => tab.id !== tabId);
      setTabs(newTabs);

      if (tabId === activeTabId) {
        const newActive = newTabs[Math.min(closedIndex, newTabs.length - 1)] ?? newTabs[0];
        setActiveTabId(newActive.id);
      }

      toast.custom(
        (toastId) => (
          <div className="relative flex min-w-[280px] max-w-[calc(100vw-2rem)] items-center gap-3 overflow-hidden rounded-2xl border border-border/80 bg-surface/95 p-2.5 pr-3 text-light-text shadow-intense backdrop-blur-md">
            <span className="absolute inset-y-2 left-0 w-0.5 rounded-r-full bg-primary" />
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/20">
              <FileText size={17} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold" title={closed.name}>
                {closed.name}
              </span>
              <span className="block text-[10px] text-dark-text">Closed · saved in Files</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setTabs((currentTabs) => {
                  if (currentTabs.some((tab) => tab.id === closed.id)) return currentTabs;
                  const restoredTabs = [...currentTabs];
                  restoredTabs.splice(Math.min(closedIndex, restoredTabs.length), 0, closed);
                  return restoredTabs;
                });
                setActiveTabId(closed.id);
                toast.dismiss(toastId);
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary/20"
              aria-label={`Undo closing ${closed.name}`}
            >
              <Undo2 size={12} aria-hidden="true" />
              Undo
            </button>
          </div>
        ),
        {
          duration: 3500,
          position: 'bottom-right',
          unstyled: true,
        }
      );
    },
    [activeTabId, tabs]
  );

  const handleTabSwitch = useCallback((tabId: string) => {
    setActiveTabId(tabId);
  }, []);

  const triggerFeedback = useCallback(() => {
    // On a phone the survey would cover the output. Held back, it asks again after a later run.
    if (isPhoneViewport() || !canShowPrompt()) return;
    if (!feedbackShownRef.current && shouldShowFeedbackSurvey()) {
      feedbackShownRef.current = true;
      openPrompt('feedback');
      setShowFeedback(true);
    }
  }, []);

  // 20-minute time-based survey trigger
  useEffect(() => {
    const timer = setTimeout(triggerFeedback, 20 * 60_000);
    return () => clearTimeout(timer);
  }, [triggerFeedback]);

  const offerAfterRun = (questionOffered = editorQuestion.question !== null) => {
    if (learnFirst !== 'off') return;
    const eligible = shouldOfferSessionPass({
      role: authStatus === 'authenticated' ? session?.user?.role : null,
      plan: authStatus === 'authenticated' ? session?.user?.plan : 'FREE',
      planExpiresAt: authStatus === 'authenticated' ? session?.user?.planExpiresAt : null,
    });
    if (offerReturnPass({ eligible, signedIn: authStatus === 'authenticated' })) return;
    // The question under the output already points at practice.
    if (!questionOffered) suggestPlaygroundPractice();
  };

  const saveSheetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancelPendingSaveSheet = () => {
    if (saveSheetTimer.current === undefined) return;
    clearTimeout(saveSheetTimer.current);
    saveSheetTimer.current = undefined;
    closePrompt('save_program');
  };

  // Leaving the page takes these two down with it, so free their slot.
  useEffect(
    () => () => {
      clearTimeout(saveSheetTimer.current);
      closePrompt('feedback');
      closePrompt('save_program');
    },
    [],
  );

  // The start card counts as a prompt: no corner card on top of it or right after it.
  useEffect(() => {
    if (learnFirst !== 'show') return;
    openPrompt('start_card');
    return () => closePrompt('start_card');
  }, [learnFirst]);

  // Bumped when Run is pressed while the program waits for INPUT.
  const [inputNudgeKey, setInputNudgeKey] = useState(0);
  const runStart = useRef({ at: 0, code: '' });

  const showEmptyHint = () =>
    toast.info('Nothing to run yet. Write some code in the editor, or pick one from Examples.', { id: 'empty-run' });

  // Stop takes Run's place in the toolbar, so the second click of a double-click
  // on Run lands on it. The keyboard shortcut and the command palette always stop.
  const handleStopClick = () => {
    if (Date.now() - runStart.current.at < DOUBLE_CLICK_GUARD_MS) {
      setInputNudgeKey((k) => k + 1);
      return;
    }
    stop();
  };

  const handleRunCode = async () => {
    if (!activeTab.content.trim()) {
      showEmptyHint();
      return;
    }
    setOutputTab('terminal');
    // Restarting the same program would only ask the same question again.
    if (waitingForInput && runStart.current.code === activeTab.content) {
      setInputNudgeKey((k) => k + 1);
      return;
    }
    runStart.current = { at: Date.now(), code: activeTab.content };
    cancelPendingSaveSheet();
    const outcome = await run(activeTab.content, { cursorLine: cursor?.line });

    // A tip means the program didn't do what they meant: a prompt would cover it,
    // so those wait for the next clean run.
    const cleanRun = outcome === 'success' && !lastRunHadNotice();
    const questionOffered =
      cleanRun &&
      learnFirst === 'off' &&
      session?.user?.role !== 'TEACHER' &&
      editorQuestion.offerAfterCleanRun(activeTab.content);
    if (
      cleanRun &&
      // Not while they are working on the question: it waits for a run of their own program.
      !onQuestionTab &&
      authStatus !== 'authenticated' &&
      (forceSavePromptFromUrl() || !hasShownSavePrompt())
    ) {
      // Let them see their output first: the sheet covers it. Another run in the
      // meantime cancels it, and it waits for the next clean one.
      openPrompt('save_program');
      saveSheetTimer.current = setTimeout(() => {
        saveSheetTimer.current = undefined;
        markSavePromptShown();
        setSaveSheetOpen(true);
      }, SAVE_SHEET_DELAY_MS);
    } else if (cleanRun) {
      // A return day's run asks for the May/June pass. The easy-question toast
      // keeps the first day. (The playground "start the Paper 2 Path" toast was
      // retired in Nov 2026: 0.8% clicked.)
      offerAfterRun(questionOffered);
    }

    // Track run count and trigger feedback survey after threshold
    try {
      const count = (parseInt(localStorage.getItem(FEEDBACK_RUN_LS_KEY) ?? '0', 10) || 0) + 1;
      localStorage.setItem(FEEDBACK_RUN_LS_KEY, String(count));
      if (count >= FEEDBACK_RUN_THRESHOLD) {
        setTimeout(triggerFeedback, 1500);
      }
    } catch { /* ignore */ }
  };

  const [postRunCtaDismissed, setPostRunCtaDismissed] = useState(true);
  const postRunCtaShownRef = useRef(false);
  useEffect(() => {
    try {
      setPostRunCtaDismissed(localStorage.getItem('playground_post_run_cta_dismissed') === '1');
    } catch {
      setPostRunCtaDismissed(false);
    }
  }, []);

  const finishedCleanly =
    !interpreterRunning &&
    entries.length > 0 &&
    !entries.some((e) => e.kind === 'error' || e.kind === 'notice');
  const showQuestionOffer =
    finishedCleanly && editorQuestion.question !== null && !editorQuestion.solved && !onQuestionTab;
  // While a question is on offer or open, it is the next step.
  const showPostRunCta = finishedCleanly && !postRunCtaDismissed && !showQuestionOffer && !onQuestionTab;

  const tracedProgram = traceProgram(runInfo, entries, activeTab.content, 'playground');
  // Left out for people in the editor-question test: only its control half sees this
  // row, so another choice in it would skew the comparison. The Trace tab has it too.
  const canTraceByHand = useMemo(
    () =>
      showPostRunCta &&
      runInfo.outcome === 'success' &&
      !inEditorQuestionTest() &&
      'quiz' in buildTraceQuiz(traceRows, runInfo.source),
    [showPostRunCta, runInfo.outcome, runInfo.source, traceRows],
  );

  useEffect(() => {
    if (showPostRunCta && !postRunCtaShownRef.current) {
      postRunCtaShownRef.current = true;
      captureEvent('post_run_cta_shown', { surface: 'playground' });
    }
  }, [showPostRunCta]);

  const handleDebugCode = async () => {
    if (!activeTab.content.trim()) {
      showEmptyHint();
      return;
    }
    setOutputTab('terminal');
    runStart.current = { at: Date.now(), code: activeTab.content };
    cancelPendingSaveSheet();
    await debugRun(activeTab.content, { cursorLine: cursor?.line });
  };

  // Register run/convert/format actions in the command palette.
  useRegisterCommands([
    { id: 'run-run', label: 'Run', group: 'Run', keywords: 'execute play', run: () => handleRunCode() },
    { id: 'run-debug', label: 'Debug (step through)', group: 'Run', keywords: 'breakpoint', run: () => handleDebugCode() },
    { id: 'run-stop', label: 'Stop execution', group: 'Run', keywords: 'cancel halt', run: () => stop() },
    { id: 'run-step', label: 'Step over', group: 'Run', keywords: 'next forward line', run: () => step() },
    { id: 'run-step-back', label: 'Step back', group: 'Run', keywords: 'previous back line', run: () => stepBack() },
    { id: 'run-continue', label: 'Continue', group: 'Run', keywords: 'resume', run: () => continueExecution() },
    { id: 'code-python', label: 'Convert to Python', group: 'Code', keywords: 'translate', run: () => handleOutputTabChange('python') },
    { id: 'code-flowchart', label: 'Convert to Flowchart', group: 'Code', keywords: 'diagram', run: () => handleOutputTabChange('flowchart') },
    { id: 'code-format', label: 'Format code', group: 'Code', keywords: 'tidy indent prettify', run: () => handleFormat() },
  ]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-background text-light-text overflow-hidden">
      <div ref={containerRef} className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Collapsed-editor rail — click to bring the editor back */}
        {collapsed === 'editor' && (
          <button
            onClick={reopenPane}
            className="group shrink-0 flex items-center justify-center gap-2 bg-surface text-dark-text
              hover:text-light-text hover:bg-surface/70 transition-colors
              h-9 w-full border-b border-border lg:h-auto lg:w-9 lg:border-b-0 lg:border-r"
            title="Show editor"
            aria-label="Show editor pane"
          >
            <PanelTopOpen className="h-3.5 w-3.5 text-primary/70 group-hover:text-primary transition-colors lg:hidden" />
            <PanelLeftOpen className="hidden h-3.5 w-3.5 text-primary/70 group-hover:text-primary transition-colors lg:block" />
            <span className="text-[10px] font-semibold tracking-[0.18em] uppercase lg:[writing-mode:vertical-rl]">
              Editor
            </span>
          </button>
        )}

        {/* Editor pane — kept mounted while collapsed so editor state survives */}
        <div
          className={`min-h-0 flex-col overflow-hidden ${collapsed === 'editor' ? 'hidden' : 'flex'}`}
          style={
            collapsed === 'editor'
              ? undefined
              : { flex: collapsed === 'output' ? '1 1 0%' : `0 0 ${splitPercent}%` }
          }
        >
          <CodeInput
            code={activeTab.content}
            onCodeChange={handleCodeChange}
            onRunCode={handleRunCode}
            onDebugCode={handleDebugCode}
            isRunning={interpreterRunning}
            waitingForInput={waitingForInput}
            isStepping={isStepping}
            debugLine={debugLine}
            errorLine={errorLine}
            errorFocusKey={errorFocusKey}
            onStep={step}
            onStepBack={stepBack}
            debugCursor={debugCursor}
            debugStepCount={debugStepCount}
            onContinue={continueExecution}
            onStop={stop}
            onStopClick={handleStopClick}
            onSelectExample={handleExampleSelect}
            onCursorChange={setCursor}
            tabs={tabs}
            activeTabId={activeTabId}
            onTabSwitch={handleTabSwitch}
            onCloseTab={handleCloseTab}
            onOpenFile={handleOpenFile}
            breakpoints={breakpoints}
            onBreakpointToggle={toggleBreakpoint}
            jumpToLine={jumpToLine}
            onJumpToLineConsumed={() => setJumpToLine(null)}
            entries={entries}
            traceRows={traceRows}
            outputTab={outputTab}
            inlineError={errorInfo}
            applyFixKey={applyFixKey}
            onFixApplied={noteFixApplied}
            onErrorExample={() => noteErrorHelp('show_example')}
            onInlineErrorDismissed={dismissErrorInfo}
          />
        </div>

        {/* Drag handle — double-click resets, arrows nudge, Home/End collapse */}
        {collapsed === null && (
          <SplitDivider
            orientation="responsive"
            onDragStart={handleDragStart}
            onDoubleClick={resetSplit}
            onKeyDown={handleDividerKeyDown}
            ariaLabel="Resize editor and output panes"
            ariaValueNow={Math.round(splitPercent)}
          />
        )}

        {/* Terminal pane */}
        <div className={`flex-1 min-h-0 flex-col overflow-hidden ${collapsed === 'output' ? 'hidden' : 'flex'}`}>
          <OutputDisplay
            entries={entries}
            runInfo={runInfo}
            inputNudgeKey={inputNudgeKey}
            isRunning={interpreterRunning}
            waitingForInput={waitingForInput}
            onInputSubmit={provideInput}
            onClear={clearEntries}
            isStepping={isStepping}
            debugVariables={debugVariables}
            onJumpToLine={(line) => {
              noteErrorHelp('jump_to_line');
              setJumpToLine(line);
            }}
            onShowErrorExample={() => noteErrorHelp('show_example')}
            quickFix={
              errorInfo?.fix
                ? { line: errorInfo.line, label: errorInfo.fix.label, applied: !!errorInfo.fixApplied }
                : null
            }
            onApplyFix={() => setApplyFixKey((k) => k + 1)}
            traceRows={traceRows}
            maxTraceRows={maxTraceRows}
            traceProgram={tracedProgram}
            emptyExtra={mistakeReview.review ? <MistakeReviewCard state={mistakeReview} /> : undefined}
            activeTab={outputTab}
            onTabChange={handleOutputTabChange}
            pythonCode={pythonConversion.code}
            pythonErrors={pythonConversion.errors}
            pythonStale={pythonStale}
            onRefreshPython={convertToPythonNow}
            flowchartNodes={flowchartConversion.nodes}
            flowchartEdges={flowchartConversion.edges}
            flowchartNotes={flowchartConversion.notes}
            flowchartErrors={flowchartConversion.errors}
            flowchartStale={flowchartStale}
            onRefreshFlowchart={convertToFlowchartNow}
            onEditFlowchart={() => {
              try {
                sessionStorage.setItem(FLOWCHART_IMPORT_KEY, activeTab.content);
              } catch {
                // storage blocked: the builder opens on the autosaved drawing instead
              }
              captureEvent('flowchart_edit_clicked', { from: 'playground' });
              window.location.assign('/flowchart?from=playground');
            }}
            postRunCta={
              showQuestionOffer && editorQuestion.question && editorQuestion.pickedBy ? (
                <EditorQuestionOffer
                  question={editorQuestion.question}
                  pickedBy={editorQuestion.pickedBy}
                  started={editorQuestion.started}
                  onStart={() => {
                    cancelPendingSaveSheet();
                    editorQuestion.start();
                  }}
                  onDismiss={editorQuestion.dismiss}
                />
              ) : showPostRunCta ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-border/70 bg-surface/60 px-2.5 py-2 text-xs font-sans">
                  <span className="text-dark-text">Next:</span>
                  <Link
                    href="/practice?from=post_run_cta"
                    onClick={() => captureEvent('post_run_cta_clicked', { destination: 'practice', surface: 'playground' })}
                    className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary hover:bg-primary/20 transition-colors"
                  >
                    <Target className="h-3 w-3" />
                    Try a Practice question
                  </Link>
                  {canTraceByHand && (
                    <button
                      type="button"
                      onClick={() => {
                        captureEvent('post_run_cta_clicked', { destination: 'trace', surface: 'playground' });
                        startTracePractice(traceRows, tracedProgram, 'post_run');
                        handleOutputTabChange('trace');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-0.5 text-light-text hover:border-primary/40 transition-colors"
                    >
                      <PencilLine className="h-3 w-3 text-primary" />
                      Trace it by hand
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      captureEvent('post_run_cta_clicked', { destination: 'flowchart', surface: 'playground' });
                      handleOutputTabChange('flowchart');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-0.5 text-light-text hover:border-primary/40 transition-colors"
                  >
                    <Workflow className="h-3 w-3 text-primary" />
                    See Flowchart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPostRunCtaDismissed(true);
                      captureEvent('post_run_cta_dismissed', { surface: 'playground' });
                      try {
                        localStorage.setItem('playground_post_run_cta_dismissed', '1');
                      } catch { /* ignore */ }
                    }}
                    aria-label="Dismiss next steps"
                    className="ml-auto p-0.5 text-dark-text/60 hover:text-light-text transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null
            }
          />
          {onQuestionTab && editorQuestion.question && (
            <EditorQuestionPanel
              question={editorQuestion.question}
              solved={editorQuestion.solved}
              checking={editorQuestion.checking}
              result={editorQuestion.result}
              checkError={editorQuestion.checkError}
              canCheck={!interpreterRunning && activeTab.content.trim() !== ''}
              onCheck={() => void editorQuestion.check(activeTab.content)}
              onClose={() => {
                editorQuestion.dismiss();
                setActiveTabId('main');
              }}
            />
          )}
        </div>

        {/* Collapsed-output rail — click to bring the terminal back */}
        {collapsed === 'output' && (
          <button
            onClick={reopenPane}
            className="group shrink-0 flex items-center justify-center gap-2 bg-surface text-dark-text
              hover:text-light-text hover:bg-surface/70 transition-colors
              h-9 w-full border-t border-border lg:h-auto lg:w-9 lg:border-t-0 lg:border-l"
            title="Show output"
            aria-label="Show output pane"
          >
            <PanelBottomOpen className="h-3.5 w-3.5 text-primary/70 group-hover:text-primary transition-colors lg:hidden" />
            <PanelRightOpen className="hidden h-3.5 w-3.5 text-primary/70 group-hover:text-primary transition-colors lg:block" />
            <span className="text-[10px] font-semibold tracking-[0.18em] uppercase lg:[writing-mode:vertical-rl]">
              Output
            </span>
          </button>
        )}
      </div>
      <Footer isRunning={isRunning} cursor={cursor} lineCount={lineCount} />
      {learnFirst === 'off' && !cameWithProgram && <OnboardingTour />}
      {learnFirst === 'show' && <LearnFirstStart oneScreen={oneScreenStart} onUseCompiler={() => setLearnFirst('off')} />}
      {showFeedback && (
        <FeedbackSurvey
          onDismiss={() => {
            closePrompt('feedback');
            setShowFeedback(false);
          }}
        />
      )}
      {saveSheetOpen && (
        <SaveProgramSheet
          onClose={() => {
            closePrompt('save_program');
            setSaveSheetOpen(false);
            offerAfterRun();
          }}
          onFlushBeforeOAuth={() => {
            try {
              saveLocalPlayground(mainTabContent);
              sessionStorage.setItem(SAVE_PROMPT_PENDING_TOAST_KEY, '1');
            } catch { /* ignore */ }
          }}
          onAuthenticated={async () => {
            hadLocalOnMount.current = true;
            try { saveLocalPlayground(mainTabContent); } catch { /* still try the cloud */ }
            const updated = await updateSession();
            closePrompt('save_program');
            setSaveSheetOpen(false);
            if (updated?.user?.id && await putPlaygroundSnapshot(updated.user.id, mainTabContent)) {
              toast.success('Program saved to your account');
            } else {
              toast.error('Could not confirm your cloud save. Please try again.');
            }
            offerAfterRun();
          }}
        />
      )}
    </div>
  );
};

export default CompilerPage;
