/**
 * `IF 90 <= Mark >= 100 THEN`: a range written the way maths writes it. The
 * grammar accepts it, but it compares TRUE/FALSE with the second number, so the
 * program runs and takes the wrong branch without any error.
 */

export interface ChainedComparison {
  /** The comparison as written, e.g. `90<=Mark>=100`. */
  written: string;
  /** The same range as two comparisons, e.g. `Mark >= 90 AND Mark <= 100`. */
  corrected: string;
  /** The whole line with the correction in place, ending in THEN / DO. */
  correctedLine: string;
}

type Op = '<' | '<=' | '>' | '>=';

const FLIP: Record<Op, Op> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };
const NUMBER = /^-?\d+(?:\.\d+)?$/;
// A number, a quoted value, or a name with an optional index / field / call.
const TERM = String.raw`(?:-?\d+(?:\.\d+)?|"[^"]*"|[A-Za-z_]\w*(?:\.\w+|\[[^\]]*\]|\([^()]*\))*)`;
const OP = String.raw`(<=|>=|<(?![->])|>)`;
const CHAIN = new RegExp(String.raw`(?<![\w.")\]])(${TERM})\s*${OP}\s*(${TERM})\s*${OP}\s*(${TERM})(?![\w.(\[])`);

const isUpper = (op: Op) => op === '<' || op === '<=';

/** `v` compared with both numbers, given each operator with `v` on its left. */
function range(v: string, op1: Op, a: string, op2: Op, b: string): string {
  // `90 <= Mark >= 100` says "at least 90 and at least 100": the student means
  // the range between the two numbers.
  if (NUMBER.test(a) && NUMBER.test(b) && isUpper(op1) === isUpper(op2)) {
    const [lo, hi] = Number(a) <= Number(b) ? [a, b] : [b, a];
    return `${v} >= ${lo} AND ${v} <= ${hi}`;
  }
  return `${v} ${op1} ${a} AND ${v} ${op2} ${b}`;
}

/** Find a chained comparison in an IF / ELSE IF / WHILE / UNTIL line. */
export function findChainedComparison(line: string): ChainedComparison | null {
  const code = line.replace(/\/\/.*$/, '').trim();
  const head = code.match(/^(IF|ELSE\s*IF|WHILE|UNTIL)\b\s*(.*?)\s*(?:\b(?:THEN|DO)\b.*)?$/i);
  if (!head || /^ELSE\b/i.test(head[2])) return null;
  const m = head[2].match(CHAIN);
  if (!m) return null;
  const [written, first, op1, middle, op2, last] = m as unknown as [string, string, Op, string, Op, string];
  const corrected =
    NUMBER.test(middle) && !NUMBER.test(first)
      ? range(first, op1, middle, op2, last)
      : range(middle, FLIP[op1], first, op2, last);
  const keyword = head[1].toUpperCase().replace(/\s+/g, ' ');
  const end = keyword === 'WHILE' ? ' DO' : keyword === 'UNTIL' ? '' : ' THEN';
  return {
    written,
    corrected,
    correctedLine: `${keyword} ${head[2].replace(written, () => corrected)}${end}`,
  };
}

/** The first chained comparison in a program, with its 1-based line. */
export function firstChainedComparison(lines: string[]): (ChainedComparison & { line: number }) | null {
  for (let i = 0; i < lines.length; i++) {
    const hit = findChainedComparison(lines[i]);
    if (hit) return { ...hit, line: i + 1 };
  }
  return null;
}

export function chainedComparisonMessage(hit: ChainedComparison): string {
  return (
    `\`${hit.written}\` does not test a range. Compare the variable twice and join with AND.\n` +
    `  Change it to:\n    ${hit.correctedLine}`
  );
}
