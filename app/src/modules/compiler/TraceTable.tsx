'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Table2, Copy, Check, AlertTriangle, PencilLine } from 'lucide-react';
import type { TraceRow } from '@/modules/interpreter/core/types';
import { examTraceTable, formatTraceVar, traceColumns } from '@/modules/compiler/traceTableModel';
import { captureEvent } from '@/modules/interpreter/analytics';
import { buildTraceQuiz } from './traceQuiz';
import { newTraceDraft, readTraceDraft, saveTraceDraft, type TraceDraft, type TraceProgram } from './tracePracticeDraft';
import TracePractice from './TracePractice';

type TraceView = 'steps' | 'exam';
const VIEW_KEY = 'trace_view';

function readStoredView(): TraceView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'exam' ? 'exam' : 'steps';
  } catch {
    return 'steps';
  }
}

interface TraceTableProps {
  rows: TraceRow[];
  maxRows: number;
  /** True while the program is still running or being stepped — drives the
   *  "current row" cursor and follow-along auto-scroll. */
  isLive?: boolean;
  /** Offers "Try it yourself" for this program. */
  program?: TraceProgram;
}

/** Opens the exercise for a finished run. False, with the reason shown, when the program can't be traced by hand. */
export function startTracePractice(rows: TraceRow[], program: TraceProgram, from: 'trace_tab' | 'post_run'): TraceDraft | string {
  const built = buildTraceQuiz(rows, program.source);
  if ('reason' in built) {
    captureEvent('trace_practice_unavailable', { surface: program.surface, from });
    return built.reason;
  }
  const draft = newTraceDraft(built.quiz);
  saveTraceDraft(rows, draft);
  captureEvent('trace_practice_started', {
    surface: program.surface,
    from,
    columns: built.quiz.columns.length,
    values: built.quiz.total,
    truncated: built.quiz.truncated,
  });
  return draft;
}

/**
 * Renders a Cambridge-style trace ("dry run") table: one row per executed
 * statement, a column per variable (in first-appearance order), and an OUTPUT
 * column. Styled after a printed exam-paper trace table — a ruled grid with a
 * serif caption — so it reads as the assessment artifact students know. Cells
 * whose value changed from the previous row are highlighted like a freshly
 * pencilled-in answer, and while the program runs the latest row is marked as
 * the current step and scrolled into view.
 */
const TraceTable: React.FC<TraceTableProps> = ({ rows, maxRows, isLive = false, program }) => {
  // The exercise belongs to one run: a new run brings new rows and closes it.
  const [practice, setPractice] = useState<{ rows: TraceRow[]; draft: TraceDraft } | null>(() => {
    const saved = readTraceDraft(rows);
    return saved && { rows, draft: saved };
  });
  const [refusal, setRefusal] = useState<{ rows: TraceRow[]; reason: string } | null>(null);
  const [copied, setCopied] = useState(false);
  // 'steps' = one row per statement (debugger view); 'exam' = the Cambridge
  // mark-scheme layout. The server only ever renders the empty state, which
  // doesn't depend on the view, so reading storage here can't mismatch.
  const [view, setView] = useState<TraceView>(readStoredView);

  const columns = useMemo(() => traceColumns(rows), [rows]);
  const exam = useMemo(() => (view === 'exam' ? examTraceTable(rows) : null), [rows, view]);

  const changeView = (next: TraceView) => {
    if (next === view) return;
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // storage blocked: the choice lasts for this page only
    }
    captureEvent('trace_view_changed', { view: next, row_count: rows.length });
  };

  // Follow execution: keep the most recent (current) row in view while live.
  const lastRowRef = useRef<HTMLTableRowElement>(null);
  const visibleRowCount = exam ? exam.rows.length : rows.length;
  useEffect(() => {
    if (isLive && lastRowRef.current) {
      lastRowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [visibleRowCount, isLive]);

  const handleCopy = () => {
    let text: string;
    if (exam) {
      const header = [...exam.columns, 'OUTPUT'].join('\t');
      const lines = exam.rows.map((r) => [...exam.columns.map((c) => r.cells[c] ?? ''), r.output ?? ''].join('\t'));
      text = [header, ...lines].join('\n');
    } else {
      const header = ['Step', 'Line', ...columns, 'OUTPUT'].join('\t');
      const lines = rows.map((row) => {
        const byName = new Map(row.variables.map((v) => [v.name, formatTraceVar(v.value, v.type)]));
        const cells = columns.map((c) => byName.get(c) ?? '');
        return [row.step, row.line, ...cells, row.output.join(' ')].join('\t');
      });
      text = [header, ...lines].join('\n');
    }
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  // Empty state — no trace recorded yet.
  if (rows.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-dark-text select-none p-4">
        <Table2 className="h-8 w-8 text-dark-text/20" />
        <div className="text-center space-y-1">
          <div className="display-serif text-base text-light-text/60">Dry-run trace</div>
          <div className="text-xs text-dark-text/50">
            Press <strong className="text-light-text">Run</strong> or <strong className="text-light-text">Debug</strong> to build a dry-run table
          </div>
          <div className="text-xs text-dark-text/30">
            Each row shows variable values after a line runs, plus any output.
          </div>
        </div>
      </div>
    );
  }

  if (program && practice?.rows === rows) {
    return (
      <TracePractice
        rows={rows}
        program={program}
        initial={practice.draft}
        onClose={() => {
          saveTraceDraft(rows, null);
          setPractice(null);
        }}
      />
    );
  }

  const tryIt = () => {
    if (!program) return;
    const started = startTracePractice(rows, program, 'trace_tab');
    if (typeof started === 'string') setRefusal({ rows, reason: started });
    else setPractice({ rows, draft: started });
  };

  const truncated = rows.length >= maxRows;

  // Ruling tones — faint grey lines that read as pencil rules on the dark sheet.
  const RULE = 'border-dark-text/10';
  // Sticky header rule via inset box-shadow (border-b detaches from a sticky cell on scroll).
  const headRule = 'shadow-[inset_0_-2px_0_0_var(--color-border)]';
  const headCell = `text-left py-1.5 px-2 font-normal sticky top-0 z-10 bg-background ${headRule}`;

  return (
    <div className="h-full flex flex-col" style={{ fontSize: 'var(--editor-font-size)' }}>
      {/* Caption bar — serif title gives it the printed-paper register */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2 shrink-0 border-b border-dark-text/10">
        <div className="flex items-baseline gap-2 min-w-0">
          <Table2 className="h-3.5 w-3.5 text-primary self-center shrink-0" />
          <h3 className="display-serif text-base font-semibold text-light-text">Trace Table</h3>
          <span className="mono-label text-dark-text/45">dry run</span>
          <span className="text-dark-text/45 text-xs whitespace-nowrap">· {rows.length} steps</span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {program?.finished && (
            <button
              type="button"
              onClick={tryIt}
              className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 font-sans text-[11px] font-semibold text-on-primary transition-colors hover:bg-primary/90"
              title="Hide the values and fill the table in yourself, like in Paper 2"
            >
              <PencilLine className="h-3 w-3" aria-hidden="true" />
              Try it yourself
            </button>
          )}
          <div role="group" aria-label="Trace table layout" className="flex rounded border border-dark-text/15 p-0.5">
            {(
              [
                ['steps', 'Every step', 'One row per line that runs, every variable filled in'],
                ['exam', 'Exam style', 'Laid out like a Cambridge mark scheme: a value only when it is assigned, blank when unchanged'],
              ] as const
            ).map(([id, label, title]) => (
              <button
                key={id}
                type="button"
                onClick={() => changeView(id)}
                aria-pressed={view === id}
                title={title}
                className={`text-[10px] px-1.5 py-0.5 rounded-sm transition-colors whitespace-nowrap ${
                  view === id ? 'bg-primary/15 text-light-text' : 'text-dark-text hover:text-light-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 text-[10px] text-dark-text hover:text-light-text px-1.5 py-1 rounded hover:bg-surface transition-colors"
            title="Copy as table (tab-separated)"
          >
            {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {refusal?.rows === rows && (
        <p role="status" className="shrink-0 px-3 pt-2 font-sans text-xs text-warning">
          {refusal.reason}
        </p>
      )}

      <div className="flex-1 min-h-0 overflow-auto px-3 pb-3 scrollbar-pretty">
        {exam ? (
          exam.rows.length === 0 ? (
            <div className="text-xs text-dark-text/50 p-3">
              No variable was assigned and nothing was output, so the exam-style table is empty.
            </div>
          ) : (
          <table className="w-full text-xs font-mono border-collapse mt-1">
            <thead>
              <tr className="text-dark-text/60">
                {exam.columns.map((name, i) => (
                  <th key={name} className={`${headCell} text-light-text/80 whitespace-nowrap ${i > 0 ? `border-l ${RULE}` : ''}`}>
                    {name}
                  </th>
                ))}
                <th className={`${headCell} text-success/70 ${exam.columns.length > 0 ? `border-l ${RULE}` : ''}`}>OUTPUT</th>
              </tr>
            </thead>
            <tbody>
              {exam.rows.map((row, rowIdx) => {
                const isCurrent = isLive && rowIdx === exam.rows.length - 1;
                return (
                  <tr
                    key={rowIdx}
                    ref={isCurrent ? lastRowRef : undefined}
                    className={`border-b ${RULE} ${isCurrent ? 'bg-primary/[0.08]' : ''} hover:bg-surface/40`}
                  >
                    {exam.columns.map((name, i) => (
                      <td
                        key={name}
                        className={`py-1 px-2 whitespace-nowrap text-light-text/85 ${i > 0 ? `border-l ${RULE}` : ''}`}
                      >
                        {row.cells[name] ?? ''}
                      </td>
                    ))}
                    <td className={`py-1 px-2 text-success/80 whitespace-pre-wrap ${exam.columns.length > 0 ? `border-l ${RULE}` : ''}`}>
                      {row.output ?? ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          )
        ) : (
        <table className="w-full text-xs font-mono border-collapse mt-1">
          <thead>
            {/* Sticky header — inset box-shadow (not border-b) so the divider
                stays put; collapsed borders detach from a sticky cell on scroll. */}
            <tr className="text-dark-text/60">
              <th className={`text-right py-1.5 pr-2 font-normal sticky top-0 left-0 z-20 bg-background ${headRule}`}>#</th>
              <th className={`text-right py-1.5 px-2 font-normal sticky top-0 z-10 bg-background ${headRule} border-l ${RULE}`}>Line</th>
              {columns.map((name) => (
                <th key={name} className={`${headCell} text-light-text/80 whitespace-nowrap border-l ${RULE}`}>
                  {name}
                </th>
              ))}
              <th className={`${headCell} text-success/70 border-l ${RULE}`}>OUTPUT</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => {
              const byName = new Map(row.variables.map((v) => [v.name, v]));
              const prev = rowIdx > 0 ? rows[rowIdx - 1] : null;
              const prevByName = prev ? new Map(prev.variables.map((v) => [v.name, v])) : null;
              const isCurrent = isLive && rowIdx === rows.length - 1;
              const zebra = rowIdx % 2 === 1 ? 'bg-surface/20' : '';
              return (
                <tr
                  key={row.step}
                  ref={isCurrent ? lastRowRef : undefined}
                  className={`trace-row-in border-b ${RULE} transition-colors ${
                    isCurrent ? 'bg-primary/[0.08]' : zebra
                  } hover:bg-surface/40`}
                >
                  <td
                    className={`text-right py-1 pr-2 sticky left-0 z-[1] ${
                      isCurrent
                        ? 'bg-background text-primary font-semibold shadow-[inset_2px_0_0_0_var(--color-primary)]'
                        : 'bg-background text-dark-text/40'
                    }`}
                  >
                    {row.step}
                  </td>
                  <td className={`text-right py-1 px-2 text-dark-text/60 border-l ${RULE}`}>{row.line}</td>
                  {columns.map((name) => {
                    const v = byName.get(name);
                    if (!v) return <td key={name} className={`py-1 px-2 text-dark-text/20 border-l ${RULE}`}>·</td>;
                    const prevV = prevByName?.get(name);
                    const changed = !prevV || prevV.value !== v.value;
                    return (
                      <td
                        key={name}
                        className={`py-1 px-2 whitespace-nowrap border-l ${RULE} ${
                          changed ? 'text-info font-medium bg-primary/[0.12]' : 'text-light-text/70'
                        }`}
                      >
                        {formatTraceVar(v.value, v.type)}
                      </td>
                    );
                  })}
                  <td className={`py-1 px-2 text-success/80 whitespace-pre-wrap border-l ${RULE}`}>{row.output.join('\n')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
      </div>

      {truncated && (
        <div className="mx-3 mb-3 mt-2 flex items-center gap-1.5 text-[10px] text-warning bg-warning/5 border border-warning/20 rounded px-2.5 py-1.5 shrink-0">
          <AlertTriangle size={11} className="shrink-0" />
          Trace stopped after {maxRows} steps — check for a long or infinite loop.
        </div>
      )}
    </div>
  );
};

export default TraceTable;
