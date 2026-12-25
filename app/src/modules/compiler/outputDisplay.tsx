'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Terminal, Trash2, ChevronRight, Bug, ChevronDown, Copy, Check, Table2, Code2, Workflow, Download, AlertTriangle, RefreshCw, Lightbulb } from 'lucide-react';
import type { OutputEntry, DebugVariable, TraceRow, PseudocodeError } from '@/modules/interpreter/core/types';
import type { FlowNode, FlowEdge } from '@/modules/interpreter/converters/flowchartConverter';
import TraceTable from './TraceTable';
import PythonView from './PythonView';
import PythonLogo from '@/shared/icons/PythonLogo';
import SplitDivider from '@/shared/ui/SplitDivider';
import { SPLIT_VARS_KEY } from './constants';
import { loadSplitPercent } from '@/shared/lib/persist';
import { formatOutputEntries } from '@/modules/compiler/formatOutputEntries';
import { LogoMark, LogoWordmark } from '@/shared/brand';

// React Flow + dagre are heavy and only needed when the Flowchart tab is opened,
// so the whole view (and its deps) is code-split out of the main bundle.
const FlowchartView = dynamic(() => import('./FlowchartView'), {
  ssr: false,
  loading: () => (
    <div className="h-full flex items-center justify-center text-xs text-dark-text/60">Loading flowchart…</div>
  ),
});

type OutputTab = 'terminal' | 'trace' | 'python' | 'flowchart';

interface TerminalHandlers {
  jumpToLine: (line: number) => void;
  toggleExample: (index: number, opening: boolean) => void;
  applyFix: () => void;
}

interface TerminalEntriesProps {
  entries: OutputEntry[];
  expandedErrors: Set<number>;
  canJump: boolean;
  fixLine: number | null;
  fixLabel: string;
  fixApplied: boolean;
  /** Stable ref, so a page re-render with new callbacks doesn't redraw every line. */
  handlers: React.RefObject<TerminalHandlers>;
}

/**
 * The terminal's lines, apart from a live INPUT row. Memoized because the
 * playground re-renders on every keystroke in the editor: with a full terminal
 * (10,000 lines after a runaway loop) redrawing them cost ~0.5 s per key, and
 * the queued keystrokes tripped React's update-depth limit (#185).
 */
const TerminalEntries = React.memo(function TerminalEntries({
  entries,
  expandedErrors,
  canJump,
  fixLine,
  fixLabel,
  fixApplied,
  handlers,
}: TerminalEntriesProps) {
  const firstErrorIdx = entries.findIndex((e) => e.kind === 'error');
  return (
    <>
      {entries.map((entry, i) => {
        if (entry.kind === 'output') {
          return (
            <div key={i} className="terminal-line flex gap-2 whitespace-pre-wrap">
              <ChevronRight className="text-primary/40 shrink-0 mt-0.5 w-[1em] h-[1em]" />
              <span className="text-light-text" translate="no">{entry.text}</span>
            </div>
          );
        }

        if (entry.kind === 'error') {
          const lineMatch = entry.text.match(/^Line (\d+)/);
          const errLine = lineMatch ? parseInt(lineMatch[1], 10) : null;
          const clickable = errLine !== null && canJump;
          const newlineIdx = entry.text.indexOf('\n');
          const summary = newlineIdx === -1 ? entry.text : entry.text.slice(0, newlineIdx);
          const detail = newlineIdx === -1 ? null : entry.text.slice(newlineIdx + 1);
          const isExpanded = expandedErrors.has(i);
          const showFix = fixLine !== null && errLine === fixLine && i === firstErrorIdx;
          return (
            <div
              key={i}
              className={`terminal-line flex gap-2 py-0.5 ${clickable ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}`}
              onClick={clickable ? () => handlers.current.jumpToLine(errLine!) : undefined}
              title={clickable ? `Click to jump to line ${errLine}` : undefined}
            >
              <span className="text-error shrink-0 font-bold">!</span>
              <span className="text-error">
                <span className="whitespace-pre-wrap">{summary}</span>
                {detail && (
                  <>
                    {' '}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlers.current.toggleExample(i, !isExpanded);
                      }}
                      className="text-error/60 hover:text-error text-xs underline underline-offset-2 transition-colors"
                    >
                      {isExpanded ? 'hide example ▲' : 'show example ▼'}
                    </button>
                    {isExpanded && (
                      <pre className="mt-1 whitespace-pre-wrap text-error/80">{detail}</pre>
                    )}
                  </>
                )}
                {showFix && (
                  <span className="block mt-1">
                    {fixApplied ? (
                      <span className="text-success text-xs">✓ Fixed — run again to check</span>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handlers.current.applyFix();
                        }}
                        className="text-xs px-2 py-0.5 rounded border border-primary/60 bg-primary/10 text-primary
                          hover:bg-primary/20 transition-colors max-w-full truncate"
                        title={fixLabel}
                      >
                        Fix it: {fixLabel.replace(/^Change to: /, '')}
                      </button>
                    )}
                  </span>
                )}
              </span>
            </div>
          );
        }

        if (entry.kind === 'notice') {
          return (
            <div key={i} className="terminal-line flex gap-2 whitespace-pre-wrap py-0.5 text-warning">
              <Lightbulb className="shrink-0 mt-0.5 w-[1em] h-[1em]" aria-label="Tip" />
              <span>{entry.text}</span>
            </div>
          );
        }

        if (entry.kind === 'input' && entry.submitted) {
          return (
            <div key={i} className="terminal-line flex flex-col">
              {entry.prompt && (
                <span className="text-primary whitespace-pre-wrap" translate="no">{entry.prompt}</span>
              )}
              <div className="flex gap-2 whitespace-pre-wrap">
                <span className="text-info/50 shrink-0">&larr;</span>
                <span className="text-dark-text/70" translate="no">{entry.variableName}:</span>
                <span className="text-info" translate="no">{entry.value}</span>
              </div>
            </div>
          );
        }

        // The live INPUT row is rendered by OutputDisplay.
        return null;
      })}
    </>
  );
});

interface OutputDisplayProps {
  entries: OutputEntry[];
  isRunning: boolean;
  waitingForInput: boolean;
  onInputSubmit: (value: string) => void;
  onClear: () => void;
  isStepping?: boolean;
  debugVariables?: DebugVariable[];
  onJumpToLine?: (line: number) => void;
  /** The student expanded an error's example. */
  onShowErrorExample?: () => void;
  /** A one-click fix for the error on `line` (shown on that error). */
  quickFix?: { line: number; label: string; applied: boolean } | null;
  onApplyFix?: () => void;
  traceRows?: TraceRow[];
  maxTraceRows?: number;
  activeTab?: OutputTab;
  onTabChange?: (tab: OutputTab) => void;
  pythonCode?: string;
  pythonErrors?: PseudocodeError[];
  pythonStale?: boolean;
  onRefreshPython?: () => void;
  flowchartNodes?: FlowNode[];
  flowchartEdges?: FlowEdge[];
  flowchartNotes?: string[];
  flowchartErrors?: PseudocodeError[];
  flowchartStale?: boolean;
  onRefreshFlowchart?: () => void;
  /** Open this program in the flowchart builder. */
  onEditFlowchart?: () => void;
  /** Optional contextual next-step bar shown under "Process finished" on a clean run. */
  postRunCta?: React.ReactNode;
}

const OutputDisplay: React.FC<OutputDisplayProps> = ({
  entries,
  isRunning,
  waitingForInput,
  onInputSubmit,
  onClear,
  isStepping = false,
  debugVariables = [],
  onJumpToLine,
  onShowErrorExample,
  quickFix = null,
  onApplyFix,
  traceRows = [],
  maxTraceRows = 1000,
  activeTab = 'terminal',
  onTabChange,
  pythonCode = '',
  pythonErrors = [],
  pythonStale = false,
  onRefreshPython,
  onEditFlowchart,
  postRunCta,
  flowchartNodes = [],
  flowchartEdges = [],
  flowchartNotes = [],
  flowchartErrors = [],
  flowchartStale = false,
  onRefreshFlowchart,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState('');
  const [varsExpanded, setVarsExpanded] = useState(true);
  const [copied, setCopied] = useState(false);
  const [expandedErrors, setExpandedErrors] = useState<Set<number>>(new Set());

  // Resizable split between variables panel and terminal (persisted)
  const [varsPanelHeight, setVarsPanelHeight] = useState(35); // percentage
  const varsPanelHeightRef = useRef(varsPanelHeight);
  useEffect(() => { varsPanelHeightRef.current = varsPanelHeight; }, [varsPanelHeight]);
  useEffect(() => { setVarsPanelHeight(loadSplitPercent(SPLIT_VARS_KEY, 35, 15, 70)); }, []);
  const varsContainerRef = useRef<HTMLDivElement>(null);
  const varsDragging = useRef(false);

  // Reset expanded errors when a new run starts (entries array replaced). Keep
  // the same Set when nothing is open, or every output flush renders twice.
  useEffect(() => { setExpandedErrors((prev) => (prev.size ? new Set() : prev)); }, [entries]);

  const terminalHandlers = useRef<TerminalHandlers>({
    jumpToLine: () => {},
    toggleExample: () => {},
    applyFix: () => {},
  });
  useEffect(() => {
    terminalHandlers.current = {
      jumpToLine: (line) => onJumpToLine?.(line),
      toggleExample: (index, opening) => {
        if (opening) onShowErrorExample?.();
        setExpandedErrors((prev) => {
          const next = new Set(prev);
          if (opening) next.add(index); else next.delete(index);
          return next;
        });
      },
      applyFix: () => onApplyFix?.(),
    };
  }, [onJumpToLine, onShowErrorExample, onApplyFix]);

  // Auto-scroll to bottom on new entries
  useEffect(() => {
    if (scrollRef.current) {
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      });
    }
  }, [entries, waitingForInput]);

  // Auto-focus input field
  useEffect(() => {
    if (waitingForInput && inputRef.current) {
      inputRef.current.focus();
    }
  }, [waitingForInput]);

  // Handle drag for variables panel resize
  const handleVarsDragStart = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      if (!isStepping || !varsExpanded) return;
      e.preventDefault();
      varsDragging.current = true;

      const onMove = (ev: MouseEvent | TouchEvent) => {
        if (!varsDragging.current || !varsContainerRef.current) return;
        const rect = varsContainerRef.current.getBoundingClientRect();
        const clientPos = 'touches' in ev ? ev.touches[0] : ev;
        const pct = ((clientPos.clientY - rect.top) / rect.height) * 100;
        setVarsPanelHeight(Math.max(15, Math.min(70, pct)));
      };

      const onEnd = () => {
        varsDragging.current = false;
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onEnd);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onEnd);
        document.removeEventListener('touchcancel', onEnd);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        try { localStorage.setItem(SPLIT_VARS_KEY, String(varsPanelHeightRef.current)); } catch { /* ignore */ }
      };

      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onEnd);
      document.addEventListener('touchmove', onMove);
      document.addEventListener('touchend', onEnd);
      // Collapsing the panel mid-drag fires touchcancel, not touchend — clean
      // up on both so a stale drag listener can't hijack later scrolling.
      document.addEventListener('touchcancel', onEnd);
    },
    [isStepping, varsExpanded]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (waitingForInput) {
      onInputSubmit(inputValue);
      setInputValue('');
    }
  };

  const handleCopyOutput = () => {
    const text = formatOutputEntries(entries);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleCopyPython = () => {
    navigator.clipboard.writeText(pythonCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleDownloadPython = () => {
    const blob = new Blob([pythonCode], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pseudocode.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatValue = (v: DebugVariable) => {
    if (v.type === 'STRING') return `"${v.value}"`;
    if (v.type === 'CHAR') return `'${v.value}'`;
    return v.value;
  };

  const typeColor = (type: string) => {
    switch (type) {
      case 'INTEGER':
      case 'REAL':
        return 'text-info';
      case 'STRING':
      case 'CHAR':
        return 'text-success';
      case 'BOOLEAN':
        return 'text-warning';
      case 'ARRAY':
        return 'text-primary';
      default:
        return 'text-dark-text';
    }
  };

  /* ── Variable watch panel ──────────────────────────────── */
  const renderVariablePanel = () => {
    if (!isStepping) return null;

    return (
      <>
        <div
          className="border-b border-border bg-surface/50 shrink-0 flex flex-col overflow-hidden"
          style={{ height: varsExpanded ? `${varsPanelHeight}%` : 'auto' }}
        >
          <button
            onClick={() => setVarsExpanded(!varsExpanded)}
            className="w-full h-8 px-3 flex items-center gap-2 text-xs hover:bg-surface transition-colors shrink-0"
          >
            <ChevronDown
              size={12}
              className={`text-dark-text transition-transform ${varsExpanded ? '' : '-rotate-90'}`}
            />
            <Bug size={12} className="text-warning" />
            <span className="font-semibold tracking-wider text-dark-text uppercase">Variables</span>
            <span className="text-dark-text/50">({debugVariables.length})</span>
          </button>

          {varsExpanded && (
            <div className="flex-1 overflow-y-auto px-3 pb-2 scrollbar-pretty">
              {debugVariables.length === 0 ? (
                <div className="text-xs text-dark-text/50 py-1 italic">No variables declared yet</div>
              ) : (
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="text-dark-text/50 border-b border-border/30">
                      <th className="text-left py-1 pr-3 font-normal">Name</th>
                      <th className="text-left py-1 pr-3 font-normal">Value</th>
                      <th className="text-left py-1 font-normal">Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {debugVariables.map((v) => (
                      <tr key={v.name} className="border-b border-border/10 hover:bg-surface/50">
                        <td className="py-1 pr-3 text-light-text">
                          {v.name}
                          {v.constant && <span className="text-warning/50 ml-1 text-[9px]">const</span>}
                        </td>
                        <td className={`py-1 pr-3 ${typeColor(v.type)}`}>{formatValue(v)}</td>
                        <td className="py-1 text-dark-text/50 text-[10px]">{v.type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {/* Drag handle for resizing variables panel */}
        {varsExpanded && (
          <SplitDivider
            orientation="row"
            onDragStart={handleVarsDragStart}
            ariaLabel="Resize variables panel"
            ariaValueNow={Math.round(varsPanelHeight)}
          />
        )}
      </>
    );
  };

  const renderPythonContent = () => {
    if (pythonErrors.length > 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-3 text-dark-text select-none p-6 text-center">
          <AlertTriangle className="h-6 w-6 text-warning" />
          <div className="text-sm text-light-text">Fix the syntax errors before converting</div>
          <div className="text-xs text-dark-text/70 max-w-md font-mono">
            {pythonErrors[0].line ? `Line ${pythonErrors[0].line}: ` : ''}{pythonErrors[0].message}
          </div>
        </div>
      );
    }
    if (!pythonCode.trim()) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-2 text-dark-text select-none p-6 text-center">
          <Code2 className="h-6 w-6 text-primary/40" />
          <div className="text-sm text-dark-text/70">Write some pseudocode to see the Python translation</div>
        </div>
      );
    }
    return <PythonView code={pythonCode} />;
  };

  const renderFlowchartContent = () => {
    if (flowchartErrors.length > 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-3 text-dark-text select-none p-6 text-center">
          <AlertTriangle className="h-6 w-6 text-warning" />
          <div className="text-sm text-light-text">Fix the syntax errors before converting</div>
          <div className="text-xs text-dark-text/70 max-w-md font-mono">
            {flowchartErrors[0].line ? `Line ${flowchartErrors[0].line}: ` : ''}{flowchartErrors[0].message}
          </div>
        </div>
      );
    }
    if (flowchartNodes.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-2 text-dark-text select-none p-6 text-center">
          <Workflow className="h-6 w-6 text-primary/40" />
          <div className="text-sm text-dark-text/70">Write some pseudocode to see the flowchart</div>
        </div>
      );
    }
    return (
      <div className="h-full flex flex-col">
        <div className="relative flex-1 min-h-0">
          <FlowchartView nodes={flowchartNodes} edges={flowchartEdges} />
          {onEditFlowchart && (
            <button
              type="button"
              onClick={onEditFlowchart}
              className="absolute top-2 right-2 z-10 inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-surface px-2.5 py-1.5 text-xs font-semibold text-primary shadow hover:bg-primary/10"
              title="Open this flowchart in the builder to change it, run it and step through it"
            >
              <Workflow className="h-3.5 w-3.5" />
              Edit as flowchart
            </button>
          )}
        </div>
        {flowchartNotes.length > 0 && (
          <div className="shrink-0 max-h-24 overflow-y-auto scrollbar-pretty border-t border-border bg-surface/50 px-3 py-1.5 text-[11px] text-dark-text/70">
            {flowchartNotes.map((note, i) => (
              <div key={i} className="flex gap-1.5">
                <span className="text-warning/70">•</span>
                <span>{note}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderContent = () => {
    // Welcome state — no run yet
    if (!isRunning && entries.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-3 text-dark-text select-none p-4">
          <LogoMark size={52} animate className="text-light-text shrink-0" />
          <LogoWordmark className="text-light-text" />
          <div className="text-xs text-dark-text/40">
            <span className="hidden md:inline">Write code on the left, run with <kbd>Ctrl+Enter</kbd></span>
            <span className="md:hidden">Write code above, tap Run to execute</span>
          </div>
        </div>
      );
    }

    const hadError = entries.some((e) => e.kind === 'error');
    // The live INPUT row changes on every key the student types into it, so it
    // renders outside the memoized list. It is always the last entry: the
    // program is paused on it.
    const last = entries[entries.length - 1];
    const activeInput = last?.kind === 'input' && !last.submitted ? last : null;

    return (
      <div
        className="p-4 font-mono"
        style={{
          fontSize: 'var(--editor-font-size)',
          fontFamily: 'var(--editor-font-family)',
          letterSpacing: 'var(--editor-letter-spacing)',
        }}
      >
        <TerminalEntries
          entries={entries}
          expandedErrors={expandedErrors}
          canJump={!!onJumpToLine}
          fixLine={quickFix?.line ?? null}
          fixLabel={quickFix?.label ?? ''}
          fixApplied={quickFix?.applied ?? false}
          handlers={terminalHandlers}
        />

        {activeInput && (
          <div className="terminal-line flex flex-col my-1">
            {activeInput.prompt && (
              <span className="text-primary whitespace-pre-wrap" translate="no">{activeInput.prompt}</span>
            )}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <span className="text-info terminal-cursor shrink-0">&gt;</span>
              <span className="text-dark-text/70 shrink-0" translate="no">{activeInput.variableName}:</span>
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="flex-1 bg-transparent border-b border-primary/50
                  text-info outline-none font-mono py-0.5 px-0.5
                  focus:border-info"
                style={{ fontSize: 'inherit' }}
                autoFocus
              />
            </form>
          </div>
        )}

        {/* Stepping indicator */}
        {isStepping && entries.length === 0 && (
          <div className="flex items-center gap-2 text-warning">
            <Bug size={14} />
            <span>Debugging — use Step or Continue</span>
          </div>
        )}

        {/* Running indicator — the "compiling" beat before output streams in */}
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

        {/* Process exit — status-aware so a clean run reads as success */}
        {!isRunning && entries.length > 0 && (
          <div
            className={`terminal-line mt-3 pt-2 border-t border-border/50 text-xs flex items-center gap-1.5 ${
              hadError ? 'text-error/70' : 'text-success/70'
            }`}
          >
            <span className={`inline-block w-1.5 h-1.5 rounded-full ${hadError ? 'bg-error/60' : 'bg-success/60'}`} />
            {hadError ? 'Process exited with errors' : 'Process finished'}
          </div>
        )}
        {!isRunning && entries.length > 0 && !hadError && postRunCta}
      </div>
    );
  };

  return (
    <div className="@container flex-1 min-h-0 flex flex-col">
      {/* Panel header — Terminal / Trace tabs. Icons never disappear; labels
          collapse to icon-only (except the active tab) when the pane is
          narrow, keyed to the pane's own width via container queries. */}
      <div className="h-9 bg-surface border-b border-border flex items-center gap-1 px-1 sm:px-2 shrink-0">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto scrollbar-none">
          <button
            onClick={() => onTabChange?.('terminal')}
            className={`flex shrink-0 items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors @md:px-2.5 ${
              activeTab === 'terminal'
                ? 'bg-background text-light-text font-medium'
                : 'text-dark-text hover:text-light-text hover:bg-background/50'
            }`}
            title="Program output and input"
          >
            <Terminal className="h-3.5 w-3.5 shrink-0" />
            <span className={activeTab === 'terminal' ? '' : 'hidden @md:inline'}>Terminal</span>
            {isStepping && <Bug size={12} className="text-warning" />}
            {isRunning && !isStepping && (
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            )}
          </button>
          <button
            onClick={() => onTabChange?.('trace')}
            className={`flex shrink-0 items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors @md:px-2.5 ${
              activeTab === 'trace'
                ? 'bg-background text-light-text font-medium'
                : 'text-dark-text hover:text-light-text hover:bg-background/50'
            }`}
            title="Trace table (dry run)"
          >
            <Table2 className="h-3.5 w-3.5 shrink-0" />
            <span className={activeTab === 'trace' ? '' : 'hidden @md:inline'}>Trace</span>
            {traceRows.length > 0 && (
              <span className="text-[10px] font-mono text-dark-text/60">{traceRows.length}</span>
            )}
          </button>
          <button
            onClick={() => onTabChange?.('python')}
            className={`flex shrink-0 items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors @md:px-2.5 ${
              activeTab === 'python'
                ? 'bg-background text-light-text font-medium'
                : 'text-dark-text hover:text-light-text hover:bg-background/50'
            }`}
            title="Convert this pseudocode to Python"
          >
            <PythonLogo className="h-3.5 w-3.5 shrink-0" />
            <span className={activeTab === 'python' ? '' : 'hidden @md:inline'}>Python</span>
          </button>
          <button
            onClick={() => onTabChange?.('flowchart')}
            className={`flex shrink-0 items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors @md:px-2.5 ${
              activeTab === 'flowchart'
                ? 'bg-background text-light-text font-medium'
                : 'text-dark-text hover:text-light-text hover:bg-background/50'
            }`}
            title="Convert this pseudocode to a flowchart"
          >
            <Workflow className="h-3.5 w-3.5 shrink-0" />
            <span className={activeTab === 'flowchart' ? '' : 'hidden @md:inline'}>Flowchart</span>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {activeTab === 'terminal' && entries.length > 0 && (
            <button
              onClick={handleCopyOutput}
              className="opacity-60 hover:opacity-100 transition-opacity p-1 rounded hover:bg-background"
              title="Copy output"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          )}
          {activeTab === 'terminal' && (
            <button
              onClick={onClear}
              className="opacity-60 hover:opacity-100 transition-opacity p-1 rounded hover:bg-background"
              title="Clear terminal"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {activeTab === 'python' && (
            <button
              onClick={onRefreshPython}
              className={`transition-opacity p-1 rounded hover:bg-background ${
                pythonStale ? 'text-warning opacity-100' : 'opacity-60 hover:opacity-100'
              }`}
              title={pythonStale ? 'Code changed since converting — click to re-convert' : 'Re-convert from current code'}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
          {activeTab === 'python' && pythonCode && pythonErrors.length === 0 && (
            <>
              <button
                onClick={handleCopyPython}
                className="opacity-60 hover:opacity-100 transition-opacity p-1 rounded hover:bg-background"
                title="Copy Python"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={handleDownloadPython}
                className="opacity-60 hover:opacity-100 transition-opacity p-1 rounded hover:bg-background"
                title="Download .py"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {activeTab === 'flowchart' && (
            <button
              onClick={onRefreshFlowchart}
              className={`transition-opacity p-1 rounded hover:bg-background ${
                flowchartStale ? 'text-warning opacity-100' : 'opacity-60 hover:opacity-100'
              }`}
              title={flowchartStale ? 'Code changed since converting — click to re-convert' : 'Re-convert from current code'}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content area */}
      {activeTab === 'python' ? (
        <div className="flex-1 min-h-0 bg-background overflow-hidden flex flex-col">
          {pythonStale && pythonCode && pythonErrors.length === 0 && (
            <button
              onClick={onRefreshPython}
              className="shrink-0 flex items-center justify-center gap-1.5 px-3 py-1 text-[11px]
                bg-warning/10 text-warning/90 hover:bg-warning/20 border-b border-warning/20 transition-colors"
            >
              <RefreshCw className="h-3 w-3" />
              Code changed since this was converted — click to refresh
            </button>
          )}
          {renderPythonContent()}
        </div>
      ) : activeTab === 'flowchart' ? (
        <div className="flex-1 min-h-0 bg-background overflow-hidden flex flex-col">
          {flowchartStale && flowchartNodes.length > 0 && flowchartErrors.length === 0 && (
            <button
              onClick={onRefreshFlowchart}
              className="shrink-0 flex items-center justify-center gap-1.5 px-3 py-1 text-[11px]
                bg-warning/10 text-warning/90 hover:bg-warning/20 border-b border-warning/20 transition-colors"
            >
              <RefreshCw className="h-3 w-3" />
              Code changed since this was converted — click to refresh
            </button>
          )}
          <div className="flex-1 min-h-0">{renderFlowchartContent()}</div>
        </div>
      ) : activeTab === 'trace' ? (
        <div className="flex-1 min-h-0 bg-background overflow-auto scrollbar-pretty">
          <TraceTable rows={traceRows} maxRows={maxTraceRows} isLive={isRunning || isStepping} />
        </div>
      ) : (
        <div ref={varsContainerRef} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Variable watch panel (shown during debug) */}
          {renderVariablePanel()}

          {/* Terminal output */}
          <div ref={scrollRef} className="flex-1 min-h-0 bg-background overflow-y-auto scrollbar-pretty">
            {renderContent()}
          </div>
        </div>
      )}
    </div>
  );
};

export default OutputDisplay;
