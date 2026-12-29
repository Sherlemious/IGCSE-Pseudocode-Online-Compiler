'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, CheckCircle2, RotateCcw } from 'lucide-react';
import { captureEvent } from '@/modules/interpreter/analytics';
import ProgramLines, { type LineNote } from '../ProgramLines';
import { checkFindErrors, type FindErrorsResult, type LineVerdict } from './check';
import { FIND_ERRORS_TASKS, plantedLines, type FindErrorsTask } from './tasks';

const DONE_KEY = 'find_errors_done';

function readDone(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]') as unknown;
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function noteFor(task: FindErrorsTask, line: number, verdict: LineVerdict): LineNote {
  switch (verdict) {
    case 'fixed':
      return { tone: 'good', text: task.errors.find((e) => e.line === line)?.why ?? '' };
    case 'not_yet':
      return { tone: 'bad', text: 'There is an error on this line, but this does not fix it yet.' };
    case 'was_right':
      return { tone: 'bad', text: 'This line was right before you changed it.' };
    case 'harmless':
      return { tone: 'plain', text: 'This works too, but the line had no error.' };
  }
}

export default function FindErrors() {
  const [index, setIndex] = useState(0);
  const [lines, setLines] = useState<string[]>(() => plantedLines(FIND_ERRORS_TASKS[0]));
  const [editing, setEditing] = useState<number | null>(null);
  const [result, setResult] = useState<FindErrorsResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const attempts = useRef(0);
  const task = FIND_ERRORS_TASKS[index];
  const shown = plantedLines(task);

  const open = useCallback((next: number, from: string) => {
    const nextTask = FIND_ERRORS_TASKS[next];
    setIndex(next);
    setLines(plantedLines(nextTask));
    setEditing(null);
    setResult(null);
    setRevealed(false);
    attempts.current = 0;
    captureEvent('find_errors_opened', { task: nextTask.id, from });
  }, []);

  // First program not solved here yet. After mount: it is kept in this browser.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const solved = readDone();
    setDone(solved);
    const next = FIND_ERRORS_TASKS.findIndex((t) => !solved.includes(t.id));
    open(Math.max(next, 0), new URLSearchParams(window.location.search).get('from') ?? 'direct');
  }, [open]);

  const change = (line: number, text: string) => {
    setLines((current) => current.map((l, i) => (i === line - 1 ? text : l)));
    setResult(null);
  };

  const check = async () => {
    if (checking) return;
    setChecking(true);
    setEditing(null);
    const next = await checkFindErrors(task, lines);
    attempts.current += 1;
    setResult(next);
    setChecking(false);
    captureEvent('find_errors_checked', {
      task: task.id,
      fixed: next.fixed,
      total: next.total,
      false_alarms: Object.values(next.verdicts).filter((v) => v === 'was_right').length,
      attempt: attempts.current,
      solved: next.solved,
    });
    if (next.solved && !done.includes(task.id)) {
      const all = [...done, task.id];
      setDone(all);
      try {
        localStorage.setItem(DONE_KEY, JSON.stringify(all));
      } catch {
        /* storage blocked: the tick lasts for this visit */
      }
    }
  };

  const reveal = () => {
    captureEvent('find_errors_revealed', { task: task.id, attempts: attempts.current });
    setLines([...task.lines]);
    setEditing(null);
    setRevealed(true);
  };

  const notes: Record<number, LineNote> = revealed
    ? Object.fromEntries(task.errors.map((e) => [e.line, { tone: 'good' as const, text: e.why }]))
    : Object.fromEntries(
        Object.entries(result?.verdicts ?? {}).map(([line, verdict]) => [line, noteFor(task, Number(line), verdict)]),
      );
  const untouched = lines.every((l, i) => l === shown[i]);
  const finished = revealed || result?.solved;
  const left = result ? result.total - result.fixed : 0;
  const nextIndex = FIND_ERRORS_TASKS.findIndex((t, i) => i !== index && !done.includes(t.id));

  return (
    <div>
      <nav aria-label="Programs" className="flex flex-wrap gap-1.5">
        {FIND_ERRORS_TASKS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={() => open(i, 'list')}
            aria-current={i === index || undefined}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
              i === index
                ? 'border-primary/50 bg-primary/10 text-light-text'
                : 'border-border text-dark-text hover:border-primary/40 hover:text-light-text'
            }`}
          >
            {done.includes(t.id) && <Check className="h-3 w-3 text-success" aria-label="Solved" />}
            {t.title}
          </button>
        ))}
      </nav>

      <h2 className="mt-7 text-lg font-semibold text-light-text">{task.title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-light-text">{task.goal}</p>
      <p className="mb-3 mt-2 text-sm text-dark-text">
        There are {task.errors.length} errors. Click a line to correct it.
      </p>

      <ProgramLines
        lines={lines}
        editing={editing}
        onEdit={setEditing}
        onChange={change}
        onSubmit={() => setEditing(null)}
        changed={(line) => lines[line - 1] !== shown[line - 1]}
        notes={notes}
        locked={!!finished}
      />

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm" aria-live="polite">
        {finished ? (
          <>
            {revealed ? (
              <p className="text-light-text">This is the corrected program.</p>
            ) : (
              <p className="inline-flex items-center gap-1.5 font-semibold text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                You found all {task.errors.length} errors.
              </p>
            )}
            {nextIndex >= 0 ? (
              <button
                type="button"
                onClick={() => open(nextIndex, 'next')}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 font-semibold text-on-primary transition-colors hover:bg-primary/90"
              >
                Next program
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <Link href="/practice?from=find_errors" className="font-semibold text-primary hover:underline">
                That was the last one. Write a program of your own next.
              </Link>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void check()}
              disabled={untouched || checking}
              className="rounded-md bg-primary px-3.5 py-2 font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Check
            </button>
            {result && (
              <p className="text-light-text">
                {result.fixed} of {result.total} fixed.{' '}
                {left > 0
                  ? `${left} still to ${Object.values(result.verdicts).includes('not_yet') ? 'fix' : 'find'}.`
                  : 'Now undo the lines that were already right.'}
              </p>
            )}
            {!untouched && (
              <button
                type="button"
                onClick={() => {
                  setLines([...shown]);
                  setEditing(null);
                  setResult(null);
                }}
                className="inline-flex items-center gap-1 text-dark-text transition-colors hover:text-light-text"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Start over
              </button>
            )}
            {result && (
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
