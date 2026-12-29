'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, PencilLine, Plus, X } from 'lucide-react';
import type { TraceRow } from '@/modules/interpreter/core/types';
import { captureEvent } from '@/modules/interpreter/analytics';
import { checkTrace, OUTPUT_COLUMN, type CellMark } from './traceQuiz';
import { saveTraceDraft, type TraceDraft, type TraceProgram } from './tracePracticeDraft';

const CELL_TONE: Record<Exclude<CellMark, null>, string> = {
  right: 'bg-success/15 text-success',
  repeat: 'text-dark-text',
  wrong: 'bg-error/15 text-error',
};

const ORDINAL = ['first', 'second', 'third'];
const ordinal = (n: number) => ORDINAL[n - 1] ?? `${n}th`;

/** One function for every render, so React calls it only when the element appears. */
function scrollIntoViewOnce(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest' });
}

/** The trace table with its values taken out, for the student to fill in. */
export default function TracePractice({
  rows,
  program,
  initial,
  onClose,
}: {
  rows: TraceRow[];
  program: TraceProgram;
  initial: TraceDraft;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const gridRef = useRef<HTMLTableSectionElement>(null);
  const { quiz, answers, check, revealed } = draft;
  const lines = program.source.split('\n');

  useEffect(() => saveTraceDraft(rows, draft), [rows, draft]);

  const type = (r: number, c: number, value: string) =>
    setDraft((d) => ({
      ...d,
      answers: d.answers.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? value : cell)) : row)),
      // The marks are about what was checked.
      check: null,
    }));

  const move = (e: React.KeyboardEvent, r: number, c: number) => {
    const down = e.key === 'Enter' || e.key === 'ArrowDown';
    if (!down && e.key !== 'ArrowUp') return;
    e.preventDefault();
    gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r + (down ? 1 : -1)}-${c}"]`)?.focus();
  };

  const submit = () => {
    const result = checkTrace(quiz, answers);
    const attempts = draft.attempts + 1;
    setDraft((d) => ({ ...d, check: result, attempts }));
    captureEvent('trace_practice_checked', {
      surface: program.surface,
      right: result.right,
      total: result.total,
      solved: result.solved,
      attempt: attempts,
    });
  };

  const reveal = () => {
    captureEvent('trace_practice_revealed', { surface: program.surface, attempts: draft.attempts });
    setDraft((d) => ({ ...d, revealed: true }));
  };

  const empty = answers.every((row) => row.every((cell) => !cell.trim()));
  const miss = check?.firstMiss;
  const RULE = 'border-dark-text/15';

  return (
    <div className="flex h-full flex-col font-sans text-xs">
      <div className="flex shrink-0 items-center gap-2 border-b border-dark-text/10 px-3 pb-2 pt-3">
        <PencilLine className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <h3 className="display-serif min-w-0 flex-1 text-base font-semibold text-light-text">Fill in the trace table</h3>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-dark-text transition-colors hover:bg-surface hover:text-light-text"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Close
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-auto px-3 py-3 scrollbar-pretty">
        <p className="max-w-prose leading-relaxed text-light-text">
          Read the program and write a value each time one is set. Leave a cell empty when it hasn&apos;t changed.
          {quiz.truncated && ` Only the first ${quiz.rowCount} rows are asked for.`}
          {quiz.leavesOut && ' Arrays and records are left out.'}
        </p>
        {program.edited && (
          <p className="max-w-prose text-warning">
            You have changed the program since this run. This table is for the version below. Run it again to trace the
            new one.
          </p>
        )}
        {program.inputs.length > 0 && (
          <p className="text-light-text">
            <span className="text-dark-text">Inputs, in order: </span>
            <span className="font-mono" translate="no">
              {program.inputs.map((input) => `${input.name} = ${input.value}`).join(', ')}
            </span>
          </p>
        )}
        <details className="max-w-2xl rounded border border-border" open={program.edited || undefined}>
          <summary className="cursor-pointer px-2.5 py-1.5 text-dark-text hover:text-light-text">Show the program</summary>
          <pre className="max-h-56 overflow-auto border-t border-border px-2.5 py-2 font-mono leading-relaxed" translate="no">
            {lines.map((line, i) => (
              <div key={i} className={miss?.line === i + 1 ? 'bg-warning/15' : undefined}>
                <span className="mr-3 inline-block w-5 select-none text-right text-dark-text">{i + 1}</span>
                <span className="text-light-text">{line}</span>
              </div>
            ))}
          </pre>
        </details>

        <div className="overflow-x-auto">
          <table className="border-collapse font-mono text-xs">
            <thead>
              <tr>
                {quiz.columns.map((name) => (
                  <th key={name} scope="col" className={`border ${RULE} px-2 py-1.5 text-left font-normal text-light-text`} translate="no">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody ref={gridRef}>
              {answers.map((row, r) => (
                <tr key={r}>
                  {row.map((value, c) => {
                    const mark = check?.marks[r]?.[c] ?? null;
                    const column = quiz.columns[c];
                    return (
                      <td key={column} className={`border ${RULE} p-0`}>
                        <input
                          value={value}
                          data-cell={`${r}-${c}`}
                          onChange={(e) => type(r, c, e.target.value)}
                          onKeyDown={(e) => move(e, r, c)}
                          aria-label={`${column}, row ${r + 1}`}
                          aria-invalid={mark === 'wrong' || undefined}
                          autoComplete="off"
                          autoCapitalize="off"
                          autoCorrect="off"
                          spellCheck={false}
                          className={`h-8 px-2 outline-none transition-colors focus:bg-primary/10 focus:ring-1 focus:ring-inset focus:ring-primary ${
                            column === OUTPUT_COLUMN ? 'w-44' : 'w-24'
                          } ${mark ? CELL_TONE[mark] : 'bg-transparent text-light-text'}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() => setDraft((d) => ({ ...d, answers: [...d.answers, quiz.columns.map(() => '')] }))}
          className="inline-flex items-center gap-1 text-dark-text transition-colors hover:text-light-text"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add a row
        </button>

        {revealed && (
          // On a phone it would open below the fold.
          <div ref={scrollIntoViewOnce}>
            <p className="mb-1.5 font-semibold text-light-text">Answer</p>
            <div className="overflow-x-auto">
              <table className="border-collapse font-mono text-xs" translate="no">
                <thead>
                  <tr>
                    {quiz.columns.map((name) => (
                      <th key={name} scope="col" className={`border ${RULE} px-2 py-1 text-left font-normal text-dark-text`}>
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {quiz.answer.map((row, r) => (
                    <tr key={r}>
                      {row.map((value, c) => (
                        <td key={quiz.columns[c]} className={`h-7 min-w-16 border ${RULE} px-2 text-light-text`}>
                          {value}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-surface px-3 py-2.5" aria-live="polite">
        {check?.solved ? (
          <>
            <p className="inline-flex items-center gap-1.5 font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Correct. All {check.total} values are right.
            </p>
            <Link
              href="/practice/find-errors?from=trace_practice"
              className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 font-semibold text-primary transition-colors hover:bg-primary/20"
            >
              Next: find the errors
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={submit}
              disabled={empty}
              className="rounded-md bg-primary px-3 py-1.5 font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Check
            </button>
            {check && (
              <p className="min-w-0 flex-1 basis-52 leading-relaxed text-light-text">
                <span className="font-semibold">
                  {check.right} of {check.total} values are right.
                </span>{' '}
                {miss ? (
                  <>
                    Start with the {ordinal(miss.nth)}{' '}
                    {miss.column === OUTPUT_COLUMN ? 'output' : <>value of <code translate="no">{miss.column}</code></>}. It
                    comes from line {miss.line}
                    {lines[miss.line - 1]?.trim() && (
                      <>
                        : <code translate="no">{lines[miss.line - 1].trim()}</code>
                      </>
                    )}
                  </>
                ) : (
                  'Nothing is missing. The values in red should not be there.'
                )}
              </p>
            )}
            {draft.attempts > 0 && !revealed && (
              <button type="button" onClick={reveal} className="text-dark-text underline-offset-2 hover:text-light-text hover:underline">
                Show the answer
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
