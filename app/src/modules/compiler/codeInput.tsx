'use client';

import React, { useRef, useCallback, useEffect, useState } from 'react';
import {
  FileCode,
  Play,
  Square,
  Keyboard,
  X,
  Bug,
  SkipBack,
  SkipForward,
  FastForward,
  ChevronDown,
  Book,
  HardDrive,
  FilePlus,
  Download,
  Link2,
  Copy,
  Image as ImageIcon,
} from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { toast } from 'sonner';
import { usePostHog } from 'posthog-js/react';
import type { PasteCleanup } from './pasteCleanup';
import ExamplePicker from './examplePicker';
import FileViewer from './fileViewer';
import CodeMirrorEditor from './CodeMirrorEditor';
import { EditorUndoButtons, useEditorHistory } from './editorHistory';
import dynamic from 'next/dynamic';
import { useTheme } from '@/theme/ThemeContext';
import { useRegisterCommands } from '@/shared/ui/CommandPalette';
import { editorCodeUrl } from '@/modules/compiler/editorShare';
import type { OutputEntry, TraceRow } from '@/modules/interpreter/core/types';
import type { ErrorInfo } from '@/modules/interpreter/useInterpreter';

// The export studio (and html-to-image behind it) only loads once opened.
const ExportStudio = dynamic(() => import('./export/ExportStudio'), { ssr: false });

const SHORTCUT_HINT_KEY = 'pseudocode_seen_shortcut_hint';

export interface EditorTab {
  id: string;
  name: string;
  content: string;
}

export interface CursorPosition {
  line: number;
  col: number;
}

interface CodeInputProps {
  code: string;
  onCodeChange: (code: string) => void;
  onRunCode: () => void;
  onDebugCode: () => void;
  isRunning: boolean;
  waitingForInput: boolean;
  isStepping: boolean;
  debugLine: number | null;
  errorLine?: number | null;
  onStep: () => void;
  onStepBack: () => void;
  debugCursor: number;
  debugStepCount: number;
  onContinue: () => void;
  onStop: () => void;
  /** The toolbar's Stop button (ignores the tail of a double-click on Run). */
  onStopClick: () => void;
  onSelectExample: (code: string) => void;
  onCursorChange?: (pos: CursorPosition) => void;
  tabs: EditorTab[];
  activeTabId: string;
  onTabSwitch: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onOpenFile: (fileName: string, content: string) => void;
  breakpoints?: Set<number>;
  onBreakpointToggle?: (line: number) => void;
  jumpToLine?: number | null;
  onJumpToLineConsumed?: () => void;
  errorFocusKey?: number;
  entries?: OutputEntry[];
  traceRows?: TraceRow[];
  outputTab?: 'terminal' | 'trace' | 'python' | 'flowchart';
  inlineError?: ErrorInfo | null;
  applyFixKey?: number;
  onFixApplied?: (surface: 'editor' | 'terminal') => void;
  onErrorExample?: () => void;
  onInlineErrorDismissed?: () => void;
}

/** A labelled item inside the Open / Export dropdowns. */
const MenuItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  onSelect: () => void;
}> = ({ icon, label, onSelect }) => (
  <Popover.Close asChild>
    <button
      onClick={onSelect}
      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs text-light-text rounded-md
        hover:bg-background transition-colors text-left"
    >
      <span className="text-dark-text shrink-0">{icon}</span>
      {label}
    </button>
  </Popover.Close>
);

const CodeInput: React.FC<CodeInputProps> = ({
  code,
  onCodeChange,
  onRunCode,
  onDebugCode,
  isRunning,
  waitingForInput,
  isStepping,
  debugLine,
  errorLine,
  onStep,
  onStepBack,
  debugCursor,
  debugStepCount,
  onContinue,
  onStop,
  onStopClick,
  onSelectExample,
  onCursorChange,
  tabs,
  activeTabId,
  onTabSwitch,
  onCloseTab,
  onOpenFile,
  breakpoints,
  onBreakpointToggle,
  jumpToLine,
  onJumpToLineConsumed,
  errorFocusKey = 0,
  entries = [],
  traceRows = [],
  outputTab,
  inlineError,
  applyFixKey,
  onFixApplied,
  onErrorExample,
  onInlineErrorDismissed,
}) => {
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [showShortcutHint, setShowShortcutHint] = useState(false);
  const { wordWrap } = useTheme();
  const ph = usePostHog();
  const aiEggShownRef = useRef(false);
  const { actionsRef, history, onHistoryChange, undo, redo } = useEditorHistory();

  // A pasted AI/Markdown answer was trimmed down to just its code. Track it, and
  // reward the common "pasted a whole ChatGPT reply" case with a one-time nudge.
  const handlePasteCleaned = useCallback(
    (info: PasteCleanup) => {
      ph?.capture('paste_cleaned', {
        looks_ai: info.looksAi,
        stripped_prose: info.strippedProse,
        blocks: info.blockCount,
      });
      if (info.looksAi && !aiEggShownRef.current) {
        aiEggShownRef.current = true;
        toast('🤖 Spotted some AI homework help', {
          description:
            "I kept just the code and tossed the explanation. Make sure you understand it — pasting won't be an option in the real exam 😉",
        });
      } else if (info.strippedProse) {
        toast('✂️ Trimmed that paste down to just the code');
      }
    },
    [ph],
  );

  // Controlled modals — the triggers live in the Open menu (and the palette).
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [filesCreating, setFilesCreating] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  // Mounted on first open (then kept, so it can animate closed).
  const [exportMounted, setExportMounted] = useState(false);

  // Flash the Run button once when a run settles — success-tinted on a clean
  // finish, error-tinted when the run produced an error. Watches the falling
  // edge of isRunning, a new errorFocusKey (re-run of the same parse error
  // does not change errorLine), and the rising edge of errorLine.
  const [runPulse, setRunPulse] = useState<'idle' | 'success' | 'error'>('idle');
  const prevRunning = useRef(false);
  const prevErrorLine = useRef<number | null>(null);
  const prevFocusKey = useRef(0);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const justFinished = prevRunning.current && !isRunning;
    const justErrored = errorLine != null && prevErrorLine.current == null;
    const sameLineRetry = errorFocusKey > prevFocusKey.current;
    if (justErrored || sameLineRetry) {
      setRunPulse('error');
      clearTimeout(pulseTimer.current);
      pulseTimer.current = setTimeout(() => setRunPulse('idle'), 700);
    } else if (justFinished) {
      setRunPulse('success');
      clearTimeout(pulseTimer.current);
      pulseTimer.current = setTimeout(() => setRunPulse('idle'), 700);
    }
    prevRunning.current = isRunning;
    prevErrorLine.current = errorLine ?? null;
    prevFocusKey.current = errorFocusKey;
  }, [isRunning, errorLine, errorFocusKey]);
  useEffect(() => () => clearTimeout(pulseTimer.current), []);

  useEffect(() => {
    try {
      if (!localStorage.getItem(SHORTCUT_HINT_KEY)) {
        const showTimer = setTimeout(() => setShowShortcutHint(true), 2500);
        const hideTimer = setTimeout(() => {
          setShowShortcutHint(false);
          try { localStorage.setItem(SHORTCUT_HINT_KEY, 'true'); } catch { /* ignore */ }
        }, 5 * 60_000);
        return () => { clearTimeout(showTimer); clearTimeout(hideTimer); };
      }
    } catch { /* ignore */ }
  }, []);

  const dismissShortcutHint = useCallback(() => {
    setShowShortcutHint(false);
    try { localStorage.setItem(SHORTCUT_HINT_KEY, 'true'); } catch { /* ignore */ }
  }, []);

  const handleCursorChange = useCallback(
    (line: number, col: number) => {
      onCursorChange?.({ line, col });
    },
    [onCursorChange]
  );

  const handleTabMouseDown = useCallback(
    (e: React.MouseEvent, tabId: string) => {
      if (e.button === 1 && tabId !== 'main') {
        e.preventDefault();
        onCloseTab(tabId);
      }
    },
    [onCloseTab]
  );

  useEffect(() => {
    if (!tabsContainerRef.current) return;
    const activeEl = tabsContainerRef.current.querySelector('[data-active-tab="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const activeT = tabs.find((t) => t.id === activeTabId);
    a.download = activeT?.name ?? 'code.pseudo';
    a.click();
    URL.revokeObjectURL(url);
  }, [code, tabs, activeTabId]);

  const handleShareCode = useCallback(() => {
    navigator.clipboard.writeText(editorCodeUrl(code)).then(() => {
      toast.success('Link to your code copied to clipboard');
    }).catch(() => { /* clipboard unavailable */ });
  }, [code]);

  const handleCopyCode = useCallback(() => {
    navigator.clipboard.writeText(code).then(() => {
      toast.success('Code copied to clipboard');
    }).catch(() => { /* clipboard unavailable */ });
  }, [code]);

  const openExamples = useCallback(() => setExamplesOpen(true), []);
  const browseFiles = useCallback(() => { setFilesCreating(false); setFilesOpen(true); }, []);
  const newFile = useCallback(() => { setFilesCreating(true); setFilesOpen(true); }, []);
  const openExportStudio = useCallback(() => {
    setExportMounted(true);
    setExportOpen(true);
  }, []);

  // Register the editor's open/export actions in the command palette.
  useRegisterCommands([
    { id: 'open-examples', label: 'Open example…', group: 'Open', keywords: 'sample template browse', run: () => openExamples() },
    { id: 'open-files', label: 'Browse files', group: 'Open', keywords: 'storage localstorage', run: () => browseFiles() },
    { id: 'open-new-file', label: 'New file', group: 'Open', keywords: 'create', run: () => newFile() },
    { id: 'code-export-image', label: 'Export as image…', group: 'Code', keywords: 'png screenshot share card trace', run: () => openExportStudio() },
    { id: 'code-download', label: 'Download code (.pseudo)', group: 'Code', keywords: 'save export', run: () => handleDownload() },
    { id: 'code-share', label: 'Share code (copy link)', group: 'Code', keywords: 'permalink url', run: () => handleShareCode() },
    { id: 'code-copy', label: 'Copy code', group: 'Code', keywords: 'clipboard', run: () => handleCopyCode() },
    { id: 'code-undo', label: 'Undo', group: 'Code', keywords: 'back revert ctrl z deleted', run: () => undo() },
    { id: 'code-redo', label: 'Redo', group: 'Code', keywords: 'forward ctrl y', run: () => redo() },
  ]);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const activeTabName = activeTab.name;

  return (
    <div className="@container flex-1 min-h-0 flex flex-col">
      {/* Tab bar — button labels collapse to icon-only when the pane is
          narrow (container query on the pane, not the viewport). */}
      <div className="h-9 bg-surface border-b border-border flex items-center justify-between shrink-0">
        {/* Left: tabs + tools (scrollable) */}
        <div className="flex items-center min-w-0 flex-1 overflow-hidden">
          {/* Tabs container */}
          <div ref={tabsContainerRef} className="flex items-center min-w-0 overflow-x-auto scrollbar-none">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              return (
                <button
                  key={tab.id}
                  data-active-tab={isActive}
                  className={`group flex items-center gap-1.5 px-3 h-9 text-xs shrink-0 border-r border-border/50 transition-colors
                    ${
                      isActive
                        ? 'bg-background text-light-text border-t-2 border-t-primary'
                        : 'bg-surface text-dark-text hover:text-light-text hover:bg-surface/80 border-t-2 border-t-transparent'
                    }`}
                  onClick={() => onTabSwitch(tab.id)}
                  onMouseDown={(e) => handleTabMouseDown(e, tab.id)}
                  title={tab.name}
                >
                  <FileCode className={`h-3 w-3 shrink-0 ${isActive ? 'text-primary' : 'text-dark-text/60'}`} />
                  <span className="font-mono truncate max-w-[120px]">{tab.name}</span>
                  {tab.id !== 'main' && (
                    <span
                      className={`ml-0.5 rounded-sm p-0.5 shrink-0 transition-colors
                        ${isActive ? 'hover:bg-primary/20' : 'opacity-0 group-hover:opacity-100 hover:bg-primary/20'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(tab.id);
                      }}
                    >
                      <X size={10} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tool menus — Open (bring code in) · Export (act on this file) */}
          <div className="flex items-center gap-0.5 ml-1 px-1 shrink-0">
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  className="flex items-center gap-1 px-2 h-7 text-xs text-dark-text hover:text-light-text
                    hover:bg-background rounded transition-colors"
                  title="Open examples or files"
                >
                  <Book size={14} />
                  <span className="hidden @md:inline">Open</span>
                  <ChevronDown size={12} className="opacity-60" />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  sideOffset={6}
                  align="start"
                  className="z-50 min-w-[200px] rounded-lg bg-surface border border-border p-1 shadow-intense"
                >
                  <MenuItem icon={<Book size={13} />} label="Examples…" onSelect={openExamples} />
                  <MenuItem icon={<HardDrive size={13} />} label="Browse files" onSelect={browseFiles} />
                  <MenuItem icon={<FilePlus size={13} />} label="New file" onSelect={newFile} />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  className="flex items-center gap-1 px-2 h-7 text-xs text-dark-text hover:text-light-text
                    hover:bg-background rounded transition-colors"
                  title="Download, share, or export this code as an image"
                >
                  <Download size={14} />
                  <span className="hidden @md:inline">Export</span>
                  <ChevronDown size={12} className="opacity-60" />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  sideOffset={6}
                  align="start"
                  className="z-50 min-w-[200px] rounded-lg bg-surface border border-border p-1 shadow-intense"
                >
                  <MenuItem icon={<ImageIcon size={13} />} label="Export as image…" onSelect={openExportStudio} />
                  <div className="h-px bg-border my-1 mx-1" />
                  <MenuItem icon={<Download size={13} />} label="Download (.pseudo)" onSelect={handleDownload} />
                  <MenuItem icon={<Link2 size={13} />} label="Copy link to this code" onSelect={handleShareCode} />
                  <MenuItem icon={<Copy size={13} />} label="Copy code" onSelect={handleCopyCode} />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>

        {/* Right: undo, then debug/run */}
        <div className="flex items-center gap-0.5 shrink-0 px-1">
          <EditorUndoButtons
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            onUndo={undo}
            onRedo={redo}
            disabled={isStepping}
          />
          <div className="w-px h-4 bg-border mx-0.5" aria-hidden="true" />
          {isStepping && (
            <>
              <button
                onClick={onStepBack}
                disabled={debugCursor <= 0}
                className="flex items-center gap-1 px-2 py-1 text-xs text-info hover:bg-info/10 rounded transition-colors
                  disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                title="Step Back (previous statement)"
              >
                <SkipBack className="h-3.5 w-3.5" />
                <span className="hidden @md:inline">Back</span>
              </button>
              {debugStepCount > 0 && (
                <span
                  className="px-0.5 text-[10px] font-mono text-dark-text/60 tabular-nums select-none"
                  title="Current statement / statements stepped through"
                >
                  {debugCursor + 1}/{debugStepCount}
                </span>
              )}
              <button
                onClick={onStep}
                className="flex items-center gap-1 px-2 py-1 text-xs text-info hover:bg-info/10 rounded transition-colors"
                title={
                  debugCursor < debugStepCount - 1
                    ? 'Forward (next recorded statement)'
                    : 'Step Over (next statement)'
                }
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span className="hidden @md:inline">Step</span>
              </button>
              <button
                onClick={onContinue}
                className="flex items-center gap-1 px-2 py-1 text-xs text-success hover:bg-success/10 rounded transition-colors"
                title="Continue execution"
              >
                <FastForward className="h-3.5 w-3.5" />
                <span className="hidden @md:inline">Continue</span>
              </button>
            </>
          )}

          {isRunning && (
            <button
              onClick={onStopClick}
              className="flex items-center gap-1 rounded bg-error/10 px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/20 transition-colors"
              title="Stop (Ctrl+Shift+K)"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
          )}

          {!isRunning && (
            <>
              <button
                onClick={onDebugCode}
                className="flex items-center gap-1 px-2 py-1 text-xs text-warning hover:bg-warning/10 rounded transition-colors"
                title="Debug (step through code)"
              >
                <Bug className="h-3.5 w-3.5" />
                <span className="hidden @md:inline">Debug</span>
              </button>
              <button
                onClick={onRunCode}
                className={`flex items-center gap-1 rounded bg-success/10 px-2.5 py-1 text-xs font-semibold text-success hover:bg-success/20 transition-colors ${
                  runPulse === 'success' ? 'run-pulse-success' : runPulse === 'error' ? 'run-pulse-error' : ''
                }`}
                title="Run Code (Ctrl+Enter)"
                data-tour="run-button"
              >
                <Play className="h-3.5 w-3.5 pointer-events-none" />
                <span className="pointer-events-none">Run</span>
                <kbd className="hidden @2xl:inline ml-1 pointer-events-none">Ctrl+Enter</kbd>
              </button>
            </>
          )}
        </div>
      </div>

      {/* One-time shortcut hint */}
      {showShortcutHint && (
        <div className="hidden md:flex items-center justify-between px-3 py-1 bg-primary/5 border-b border-primary/15 text-[11px] text-primary/60 animate-fade-in shrink-0">
          <span>
            <kbd className="font-mono">Ctrl+Z</kbd> undo &middot; <kbd className="font-mono">Ctrl+Enter</kbd> run &middot; <kbd className="font-mono">Ctrl+K</kbd> command palette &middot; <kbd className="font-mono">Ctrl+Shift+K</kbd> stop
          </span>
          <button onClick={dismissShortcutHint} aria-label="Dismiss shortcut hint" className="ml-3 text-primary/40 hover:text-primary/70 transition-colors leading-none">
            <X size={11} />
          </button>
        </div>
      )}

      {/* Editor area */}
      <div className="flex-1 min-h-0 flex relative" data-tour="editor">
        <CodeMirrorEditor
          value={code}
          onChange={onCodeChange}
          onCursorChange={handleCursorChange}
          onRun={onRunCode}
          onStop={onStop}
          isRunning={isRunning}
          canRunWhileWaiting={waitingForInput}
          readOnly={isStepping}
          debugLine={debugLine}
          errorLine={errorLine}
          breakpoints={breakpoints}
          onBreakpointToggle={onBreakpointToggle}
          ariaLabel={`Code Editor for ${activeTabName}`}
          wordWrap={wordWrap}
          jumpToLine={jumpToLine}
          onJumpToLineConsumed={onJumpToLineConsumed}
          errorFocusKey={errorFocusKey}
          onPasteCleaned={handlePasteCleaned}
          inlineError={inlineError}
          applyFixKey={applyFixKey}
          onFixApplied={onFixApplied}
          onErrorExample={onErrorExample}
          onInlineErrorDismissed={onInlineErrorDismissed}
          actionsRef={actionsRef}
          onHistoryChange={onHistoryChange}
          historyScope={activeTabId}
        />

        {code.length === 0 && !isRunning && (
          <div className="absolute bottom-4 left-0 right-0 hidden md:flex justify-center pointer-events-none">
            <div className="flex items-center gap-1.5 text-xs text-dark-text/40">
              <Keyboard size={12} />
              <span>
                Press <kbd>Ctrl+Enter</kbd> to run
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Controlled modals (render nothing until opened) */}
      <ExamplePicker open={examplesOpen} onOpenChange={setExamplesOpen} onSelectExample={onSelectExample} />
      <FileViewer open={filesOpen} onOpenChange={setFilesOpen} initialCreating={filesCreating} onOpenFile={onOpenFile} />
      {exportMounted && (
        <ExportStudio
          open={exportOpen}
          onOpenChange={setExportOpen}
          code={code}
          fileName={activeTabName}
          entries={entries}
          traceRows={traceRows}
          outputTab={outputTab}
        />
      )}
    </div>
  );
};

export default CodeInput;
