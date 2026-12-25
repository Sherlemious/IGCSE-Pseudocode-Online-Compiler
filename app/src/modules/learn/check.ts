import { createSubmissionGrader } from '@/modules/practice/autograder';
import type { QuickFix } from '@/modules/interpreter/quickFix';
import type { FlowchartDoc } from '@/modules/interpreter/converters/flowchartDoc';
import { flowchartToPseudocode } from '@/modules/interpreter/converters/flowchartToPseudocode';
import { withoutComments } from './codeText';
import type { LearnLesson } from './types';

export type CheckReason =
  | 'passed'
  | 'quiz'
  | 'must_contain'
  | 'forbidden'
  | 'no_tests'
  | 'runtime'
  | 'wrong_output'
  | 'flowchart';

export type LessonCheckResult = {
  ok: boolean;
  message: string;
  reason: CheckReason;
  actualOutput?: string;
  /** Error category slug when the code failed to parse or run (`reason: 'runtime'`). */
  errorCategory?: string;
  /** 1-based line to explain under, when the mistake is on a specific line. */
  line?: number;
  /** One-click edit for that line, when the correction is mechanical. */
  fix?: QuickFix;
  /** Flowchart lessons: the box the problem is on. */
  nodeId?: string;
  /** Passed only because capitals and spaces were let off. `message` says what to tidy. */
  lenient?: boolean;
};

export type CheckOptions = {
  /** Insist on exact capitals and spaces, as the paper does. Off by default. */
  strict?: boolean;
};

/** Needles must appear in the code itself: a starter's comment that mentions DIV does not count. */
function containsAll(code: string, needles: string[], has = (body: string, n: string) => body.includes(n)): string | null {
  const body = withoutComments(code);
  for (const needle of needles) {
    if (!has(body, needle)) return needle;
  }
  return null;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Is `needle` in the code, whatever its capitals and spaces? `count<-count+1`
 * has `Count <- Count + 1`. Words must match whole, or `to` would be found in
 * `total`, and a keyword inside a string does not count.
 */
function hasLoosely(body: string, needle: string): boolean {
  if (body.includes(needle)) return true;
  const text = (/^[A-Z_ ]+$/.test(needle) ? body.replace(/"[^"]*"/g, '""') : body).replace(/←/g, '<-');
  // Words that sit side by side still need a space; around symbols it is optional.
  const tokens = needle.match(/\w+|<-|<>|<=|>=|[^\w\s]/g) ?? [];
  const pattern = tokens
    .map((token, i) => {
      const gap = i === 0 ? '' : /^\w/.test(token) && /\w$/.test(tokens[i - 1]) ? '\\s+' : '\\s*';
      return gap + escapeRegExp(token);
    })
    .join('');
  const start = /^\w/.test(needle) ? '(?<!\\w)' : '';
  const end = /\w$/.test(needle) ? '(?!\\w)' : '';
  return new RegExp(start + pattern + end, 'i').test(text);
}

/**
 * Same output, whatever its capitals and spaces. Line breaks still count, and so
 * does a space between two digits (`1 2` is not `12`). Lessons that change
 * capitals on purpose (UCASE, LCASE) keep comparing them.
 */
function sameLoosely(expected: string, actual: string, lesson: LearnLesson): boolean {
  const keepCase = /\b[UL]CASE\b|\bTO_(?:UPPER|LOWER)\b/i.test(lesson.solutionCode ?? '');
  const squash = (raw: string) => {
    const text = outputLines(raw)
      .map((line) => line.replace(/(?<=\d)\s+(?=\d)/g, '\0').replace(/\s+/g, ''))
      .join('\n');
    return keepCase ? text : text.toLowerCase();
  };
  return squash(expected) === squash(actual);
}

/** A line that stores with `=`, which this compiler accepts and the paper does not. */
function equalsAssignment(code: string): { line: number; original: string; corrected: string } | null {
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(\s*)([A-Za-z_]\w*(?:\[[^\]]*\])?)\s*=(?!=)\s*(.*?)\s*$/);
    if (!match) continue;
    return {
      line: i + 1,
      original: lines[i],
      corrected: `${match[1]}${match[2]} <- ${match[3]}`,
    };
  }
  return null;
}

function mustContainMessage(code: string, needle: string): { message: string; line?: number; fix?: QuickFix } {
  if (needle === '<-') {
    const found = equalsAssignment(code);
    if (found) {
      const shown = found.corrected.trim();
      return {
        message: `\`=\` compares two values. \`<-\` stores a value. Change this line to \`${shown}\`.`,
        line: found.line,
        fix: {
          id: 'assign_arrow',
          label: `Change to: ${shown}`,
          line: found.line,
          kind: 'replace',
          text: found.corrected,
          original: found.original,
        },
      };
    }
  }
  const body = withoutComments(code);
  const at = body.toLowerCase().indexOf(needle.toLowerCase());
  if (at >= 0) {
    const wrote = body.slice(at, at + needle.length);
    if (wrote !== needle) {
      const keyword = /^[A-Z_]+$/.test(needle) ? ' Keywords are written in capitals on the paper.' : '';
      return { message: `Write \`${needle}\` exactly like that — you wrote \`${wrote}\`.${keyword}` };
    }
  }
  return { message: `Your code must include \`${needle}\`.` };
}

function outputLines(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function joinLines(lines: string[]): string {
  const bits = lines.map((line) => `\`${line}\``);
  if (bits.length <= 1) return bits[0] ?? '';
  if (bits.length === 2) return `${bits[0]}, then ${bits[1]}`;
  return `${bits.slice(0, -1).join(', ')}, then ${bits[bits.length - 1]}`;
}

/** 1-based line of the nth OUTPUT in the program. */
function outputLineNumber(code: string, index: number): number | undefined {
  const nums: number[] = [];
  code.split('\n').forEach((line, i) => {
    if (/^\s*OUTPUT\b/i.test(line.replace(/\/\/.*$/, ''))) nums.push(i + 1);
  });
  return nums[index] ?? nums[0];
}

/**
 * The printed lines are the right words in the wrong order, or the right words
 * with the wrong capitals. Returns null when the output is a different answer.
 */
function explainOutputLines(
  expectedRaw: string,
  actualRaw: string,
  code: string,
  strict: boolean,
): { message: string; line?: number } | null {
  const expected = outputLines(expectedRaw);
  const actual = outputLines(actualRaw);
  if (expected.length === 0 || expected.length !== actual.length) return null;
  const key = (lines: string[]) => lines.map((line) => line.toLowerCase()).sort().join('\0');
  if (key(expected) !== key(actual)) return null;

  const mismatch = expected.findIndex((line, i) => line !== actual[i]);
  if (mismatch < 0) return null;
  const line = outputLineNumber(code, mismatch);
  const sameOrder = expected.every((line, i) => line.toLowerCase() === actual[i].toLowerCase());
  if (sameOrder) {
    const wrong = expected.flatMap((line, i) => (line === actual[i] ? [] : [{ got: actual[i], want: line }]));
    const message =
      wrong.length === 1
        ? `\`${wrong[0].got}\` should be \`${wrong[0].want}\`.`
        : `These words need capitals. You printed ${joinLines(actual)}. Print ${joinLines(expected)}.`;
    return { message, line };
  }
  const wrongCase = actual.some((got) => {
    const want = expected.find((line) => line.toLowerCase() === got.toLowerCase());
    return want !== undefined && want !== got;
  });
  const message = wrongCase && strict
    ? `Wrong order, and these words need capitals. You printed ${joinLines(actual)}. Print ${joinLines(expected)}.`
    : `Wrong order. You printed ${joinLines(actual)}. Print ${joinLines(expected)}.`;
  return { message, line };
}

/**
 * Two near-misses that dominate Learn dead-ends: the right answer wrapped in
 * extra text or lines, and `OUTPUT a, b` gluing words together (commas add no
 * space). Both are explained with the student's own output.
 */
function explainExtraOutput(expectedRaw: string, actualRaw: string, same: (a: string, b: string) => boolean): string | null {
  const expected = outputLines(expectedRaw);
  const actual = outputLines(actualRaw);
  if (expected.length === 0 || actual.length === 0) return null;
  const squash = (text: string) => text.replace(/\s+/g, '').toLowerCase();

  // Same text once spaces are ignored → spaces are missing (or extra).
  if (squash(expectedRaw) === squash(actualRaw) && expected.length === actual.length) {
    return (
      `Right words, wrong spacing. You printed \`${oneLine(actualRaw.trim())}\`. ` +
      'A comma in OUTPUT adds no space — put the space inside the quotes, like `OUTPUT Name, " is ", Age`.'
    );
  }

  // Same number of lines, but a line holds the answer plus extra words.
  if (expected.length > 1 && expected.length === actual.length) {
    const bad = expected.findIndex((line, i) => !same(line, actual[i]));
    if (bad >= 0 && actual[bad].toLowerCase().includes(expected[bad].toLowerCase())) {
      return `Line ${bad + 1} should be only \`${expected[bad]}\`, but you printed \`${actual[bad]}\`. Print just that part on its own line.`;
    }
  }

  // The answer is in the output but surrounded by extra lines.
  if (expected.length === 1 && actual.length > 1 && actual.some((line) => same(expected[0], line))) {
    return (
      `The answer \`${expected[0]}\` is there, but you also printed ${actual.length - 1} extra line(s): \`${oneLine(actualRaw.trim())}\`. ` +
      'Print it once — if an OUTPUT sits inside a loop or an ELSE, it runs for every pass.'
    );
  }

  // One line: the number/word is inside a longer sentence.
  if (expected.length === 1 && actual.length === 1 && actual[0].toLowerCase().includes(expected[0].toLowerCase())) {
    return `Print only the answer \`${expected[0]}\` — no label or extra words. You printed \`${actual[0]}\`.`;
  }
  return null;
}

const oneLine = (text: string) => text.replace(/\n/g, ' / ');
const sameOutput = (a: string, b: string) => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

function containsAny(code: string, needles: string[]): string | null {
  for (const needle of needles) {
    if (code.includes(needle)) return needle;
  }
  return null;
}

/**
 * Deterministic check used by the player and by curriculum tests.
 * Interactive Run is separate — this always feeds `tests` / `expectedOutput`
 * through the same autograder as practice questions.
 *
 * Capitals and spaces are let off unless `strict`; a lenient pass says what the
 * paper would want instead.
 */
export async function checkLessonCode(
  lesson: LearnLesson,
  code: string,
  { strict = false }: CheckOptions = {},
): Promise<LessonCheckResult> {
  if (lesson.type === 'quiz') {
    return { ok: false, reason: 'quiz', message: 'This lesson is a quiz — pick the answers on the left.' };
  }

  const missing = lesson.mustContain
    ? containsAll(code, lesson.mustContain, strict ? undefined : hasLoosely)
    : null;
  if (missing !== null) {
    const hint = mustContainMessage(code, missing);
    return { ok: false, reason: 'must_contain', message: hint.message, line: hint.line, fix: hint.fix };
  }

  const forbidden = lesson.mustNotContain ? containsAny(code, lesson.mustNotContain) : null;
  if (forbidden !== null) {
    return { ok: false, reason: 'forbidden', message: `Remove \`${forbidden}\` from your code.` };
  }

  const cases = lesson.tests?.length
    ? lesson.tests
    : lesson.expectedOutput !== undefined
      ? [{ inputs: [] as string[], expectedOutput: lesson.expectedOutput }]
      : [];

  if (cases.length === 0) {
    return { ok: false, reason: 'no_tests', message: 'This lesson has nothing to check yet.' };
  }

  // What the paper would want, shown with a lenient pass. Spaces inside the code
  // are never marked, so only a keyword in the wrong capitals is worth a word.
  const loose = lesson.mustContain?.find((n) => /^[A-Z_ ]+$/.test(n) && containsAll(code, [n]) !== null);
  let tidy = loose ? `write \`${loose}\` in capitals, like every keyword on the paper.` : null;
  const exact = strict || lesson.exactOutput === true;
  const same = (a: string, b: string) => (exact ? a === b : sameLoosely(a, b, lesson));

  const grade = createSubmissionGrader(code);
  for (let i = 0; i < cases.length; i++) {
    const test = cases[i];
    const initialFiles = test.initialFiles ? JSON.stringify(test.initialFiles) : undefined;
    const result = await grade({ inputs: test.inputs, expectedOutput: test.expectedOutput, initialFiles });
    if (result.error) {
      const where = result.error.line ? ` (line ${result.error.line})` : '';
      return {
        ok: false,
        reason: 'runtime',
        message: (result.error.hint ?? result.error.message) + where,
        errorCategory: result.error.category ?? result.error.kind,
        actualOutput: result.actualOutput,
      };
    }
    if (!result.passed && !exact && sameLoosely(test.expectedOutput, result.actualOutput, lesson)) {
      tidy =
        `copy the output exactly. The question asks for \`${oneLine(test.expectedOutput.trim())}\`, ` +
        `and you printed \`${oneLine(result.actualOutput.trim())}\`.`;
      continue;
    }
    if (!result.passed) {
      const inputs = test.inputs.map((v) => `\`${v}\``).join(', ');
      const label =
        cases.length > 1 ? `Test ${i + 1}${inputs ? ` (input ${inputs})` : ''} failed. ` : inputs ? `With input ${inputs}: ` : '';
      const expected = `Expected \`${oneLine(test.expectedOutput)}\``;
      let message: string;
      if (!result.actualOutput.trim()) {
        message = `${label}Your program printed nothing — add an OUTPUT for the answer. ${expected}.`;
      } else if (cases.slice(0, i).some((earlier) => sameOutput(earlier.expectedOutput, result.actualOutput))) {
        // Passed an earlier test, then printed that same answer again: the
        // result is fixed in the code instead of worked out from INPUT.
        message =
          `${label}${expected}, got \`${oneLine(result.actualOutput)}\` — the same answer as an earlier test. ` +
          'Work it out from the value you INPUT, not a fixed number.';
      } else {
        const explained = explainOutputLines(test.expectedOutput, result.actualOutput, code, exact);
        if (explained) {
          return {
            ok: false,
            reason: 'wrong_output',
            message: `${label}${explained.message}`,
            actualOutput: result.actualOutput,
            line: explained.line,
          };
        }
        const extra = explainExtraOutput(test.expectedOutput, result.actualOutput, same);
        message = extra
          ? `${label}${extra}`
          : `${label}${expected}, got \`${oneLine(result.actualOutput)}\`.`;
      }
      return { ok: false, reason: 'wrong_output', message, actualOutput: result.actualOutput };
    }
  }

  const passed = cases.length > 1 ? `All ${cases.length} tests passed.` : 'Output matches.';
  if (tidy) {
    return { ok: true, reason: 'passed', lenient: true, message: `${passed} In the exam, ${tidy}` };
  }
  return { ok: true, reason: 'passed', message: passed };
}

/**
 * Check a flowchart answer: it must turn into pseudocode, which then goes
 * through the same tests as a code answer. (mustContain / mustNotContain are
 * about how code is written, so they don't apply to a drawing.)
 */
export async function checkLessonFlowchart(
  lesson: LearnLesson,
  doc: FlowchartDoc,
  options?: CheckOptions,
): Promise<LessonCheckResult> {
  const program = flowchartToPseudocode(doc);
  if (program.errors.length) {
    const first = program.errors[0];
    return {
      ok: false,
      reason: 'flowchart',
      message: first.message,
      errorCategory: first.category,
      nodeId: first.nodeId,
    };
  }
  const result = await checkLessonCode(
    { ...lesson, type: 'grade', mustContain: undefined, mustNotContain: undefined },
    program.code,
    options,
  );
  // Line numbers refer to the generated pseudocode; point at the box instead.
  const nodeId = result.line ? (program.lineToNode[result.line - 1] ?? undefined) : undefined;
  return { ...result, line: undefined, fix: undefined, nodeId };
}
