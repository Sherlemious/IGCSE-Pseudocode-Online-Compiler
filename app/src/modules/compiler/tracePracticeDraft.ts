import type { OutputEntry, TraceRow } from '@/modules/interpreter/core/types';
import type { RunInfo } from '@/modules/interpreter/useInterpreter';
import type { TraceCheck, TraceQuiz } from './traceQuiz';

/** The program behind a trace, for "Try it yourself". Left out where practice isn't offered. */
export interface TraceProgram {
  /** What ran. */
  source: string;
  /** The editor holds something else now. */
  edited: boolean;
  /** What was typed into the program, in order. */
  inputs: { name: string; value: string }[];
  /** False while it runs, and after an error or Stop: the trace is only part of the program. */
  finished: boolean;
  surface: 'playground' | 'practice';
}

export interface TraceDraft {
  quiz: TraceQuiz;
  answers: string[][];
  check: TraceCheck | null;
  attempts: number;
  revealed: boolean;
}

/**
 * The open exercise of a run. Kept by the run's own trace, so the answers survive
 * a look at the Terminal tab and are gone with the next run.
 */
const drafts = new WeakMap<TraceRow[], TraceDraft>();

export const readTraceDraft = (rows: TraceRow[]): TraceDraft | null => drafts.get(rows) ?? null;

export function saveTraceDraft(rows: TraceRow[], draft: TraceDraft | null): void {
  if (draft) drafts.set(rows, draft);
  else drafts.delete(rows);
}

export function newTraceDraft(quiz: TraceQuiz): TraceDraft {
  return {
    quiz,
    answers: Array.from({ length: quiz.rowCount }, () => quiz.columns.map(() => '')),
    check: null,
    attempts: 0,
    revealed: false,
  };
}

export function traceProgram(
  runInfo: RunInfo,
  entries: OutputEntry[],
  currentCode: string,
  surface: TraceProgram['surface'],
): TraceProgram {
  return {
    source: runInfo.source,
    edited: runInfo.source !== currentCode,
    inputs: entries.flatMap((e) => (e.kind === 'input' && e.submitted ? [{ name: e.variableName, value: e.value }] : [])),
    finished: runInfo.outcome === 'success',
    surface,
  };
}
