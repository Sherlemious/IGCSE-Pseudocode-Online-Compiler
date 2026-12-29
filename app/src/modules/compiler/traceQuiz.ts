import type { TraceRow } from '@/modules/interpreter/core/types';
import { withoutComments } from '@/modules/learn/codeText';
import { examTraceTable, isOpaqueTraceType } from './traceTableModel';

/**
 * "Try the trace yourself": the exam-style table of the last run with its
 * values hidden. The student fills it in and each column is marked on its own,
 * the way a Paper 2 mark scheme does it, so starting a new row earlier or later
 * than we would is not a mistake.
 */

/** No variable can be called this: it is a keyword. */
export const OUTPUT_COLUMN = 'OUTPUT';
/** A longer trace is cut to its first rows: enough to see the pattern of a loop. */
export const MAX_QUIZ_ROWS = 12;
const MIN_QUIZ_VALUES = 3;

export interface ExpectedValue {
  value: string;
  /** Source line that set or printed it. */
  line: number;
  /** Position in the whole trace, in execution order. */
  order: number;
}

export interface TraceQuiz {
  /** Variables, then OUTPUT when the program prints. */
  columns: string[];
  rowCount: number;
  /** Every value of the run, per column, in order. */
  expected: Record<string, ExpectedValue[]>;
  /** How many of each column's values are asked for. */
  required: Record<string, number>;
  total: number;
  /** Only the first rows are asked for. */
  truncated: boolean;
  /** The program also changes arrays or records, which the table leaves out. */
  leavesOut: boolean;
  /** The table as we would fill it in, in column order. */
  answer: string[][];
}

export type TraceQuizResult = { quiz: TraceQuiz } | { reason: string };

/** Quotes, spacing and capitals are not what a trace table tests. */
function normalise(value: string): string {
  return value
    .trim()
    .replace(/^(["'“”‘’])(.*)["'“”‘’]$/, '$2')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

export function sameTraceValue(a: string, b: string): boolean {
  const x = normalise(a);
  const y = normalise(b);
  return x === y || (NUMBER.test(x) && NUMBER.test(y) && Number(x) === Number(y));
}

/** Why this program can't be worked out on paper, or null. */
function unpredictable(source: string): string | null {
  const code = withoutComments(source).replace(/"[^"\n]*"/g, '""');
  if (/\b(?:RANDOM|RAND)\s*\(/i.test(code)) {
    return "This program uses random numbers, so its values can't be worked out by hand.";
  }
  if (/\bOPENFILE\b/i.test(code)) return "This program uses a file, so the program alone doesn't tell you every value.";
  return null;
}

export function buildTraceQuiz(rows: TraceRow[], source: string): TraceQuizResult {
  const blocked = unpredictable(source);
  if (blocked) return { reason: blocked };

  const table = examTraceTable(rows);
  const expected: Record<string, ExpectedValue[]> = {};
  const required: Record<string, number> = {};
  let order = 0;
  let total = 0;
  const add = (column: string, value: string, line: number, asked: boolean) => {
    // An empty string can't be written in a cell, so it is never asked for.
    if (!normalise(value)) return;
    (expected[column] ??= []).push({ value, line, order: order++ });
    if (!asked) return;
    required[column] = (required[column] ?? 0) + 1;
    total++;
  };
  table.rows.forEach((row, i) => {
    const asked = i < MAX_QUIZ_ROWS;
    for (const [name, value] of Object.entries(row.cells)) add(name, value, row.lines[name], asked);
    if (row.output !== undefined) add(OUTPUT_COLUMN, row.output, row.outputLine ?? 0, asked);
  });

  if (total < MIN_QUIZ_VALUES) {
    return { reason: 'This program sets too few values to trace. Run one with a loop or a few more assignments.' };
  }
  const columns = [...table.columns, OUTPUT_COLUMN].filter((c) => required[c]);
  return {
    quiz: {
      columns,
      answer: table.rows
        .slice(0, MAX_QUIZ_ROWS)
        .map((row) => columns.map((c) => (c === OUTPUT_COLUMN ? row.output : row.cells[c]) ?? '')),
      rowCount: Math.min(table.rows.length, MAX_QUIZ_ROWS),
      expected,
      required,
      total,
      truncated: table.rows.length > MAX_QUIZ_ROWS,
      leavesOut: rows.some((r) => (r.writes ?? []).some((w) => isOpaqueTraceType(w.type))),
    },
  };
}

/** `repeat`: an unchanged value written again. Not needed, but not wrong. */
export type CellMark = 'right' | 'wrong' | 'repeat' | null;

export interface TraceCheck {
  /** Row by row, in the quiz's column order. */
  marks: CellMark[][];
  right: number;
  total: number;
  solved: boolean;
  /** The earliest value that is missing or wrong, in the order the program runs. */
  firstMiss: { column: string; nth: number; line: number } | null;
}

/** Pairs of [typed index, expected index] in the longest run of values that match in order. */
function align(typed: string[], expected: ExpectedValue[]): Map<number, number> {
  const m = typed.length;
  const n = expected.length;
  const best = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      best[i][j] = sameTraceValue(typed[i], expected[j].value)
        ? 1 + best[i + 1][j + 1]
        : Math.max(best[i + 1][j], best[i][j + 1]);
    }
  }
  const pairs = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (sameTraceValue(typed[i], expected[j].value)) pairs.set(i++, j++);
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

export function checkTrace(quiz: TraceQuiz, answers: string[][]): TraceCheck {
  const marks: CellMark[][] = answers.map((row) => row.map(() => null));
  let right = 0;
  let wrong = 0;
  let firstMiss: (TraceCheck['firstMiss'] & { order: number }) | null = null;

  quiz.columns.forEach((column, c) => {
    const typed = answers.flatMap((row, r) => (normalise(row[c] ?? '') ? [{ r, value: row[c] }] : []));
    const asked = quiz.required[column];
    // In a cut-off trace a student may fit in more of a column than we asked for.
    const expected = quiz.expected[column].slice(0, asked + typed.length);
    const pairs = align(typed.map((t) => t.value), expected);

    let previous: string | null = null;
    typed.forEach(({ r, value }, i) => {
      const at = pairs.get(i);
      if (at !== undefined) {
        marks[r][c] = 'right';
        previous = expected[at].value;
        if (at < asked) right++;
      } else if (previous !== null && column !== OUTPUT_COLUMN && sameTraceValue(value, previous)) {
        marks[r][c] = 'repeat';
      } else {
        marks[r][c] = 'wrong';
        wrong++;
      }
    });

    const matched = new Set(pairs.values());
    const miss = expected.findIndex((_, j) => j < asked && !matched.has(j));
    if (miss >= 0 && (!firstMiss || expected[miss].order < firstMiss.order)) {
      firstMiss = { column, nth: miss + 1, line: expected[miss].line, order: expected[miss].order };
    }
  });

  const miss = firstMiss as (TraceCheck['firstMiss'] & { order: number }) | null;
  return {
    marks,
    right,
    total: quiz.total,
    solved: right === quiz.total && wrong === 0,
    firstMiss: miss && { column: miss.column, nth: miss.nth, line: miss.line },
  };
}
