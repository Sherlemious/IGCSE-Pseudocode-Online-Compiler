/**
 * Things worth saying after a run that finished without an error but probably
 * did not do what the student meant. Shown in the terminal as a note, never as
 * an error: the program is valid.
 */
import { chainedComparisonMessage, firstChainedComparison } from './chainedComparison';

export interface RunNotice {
  id: 'never_called' | 'no_output' | 'chained_comparison';
  text: string;
}

interface Routine {
  kind: 'PROCEDURE' | 'FUNCTION';
  name: string;
  params: string;
  body: string[];
}

const codeOf = (line: string) => line.replace(/"[^"]*"/g, '""').replace(/\/\/.*$/, '').trim();

/** Top-level routines and the code outside them. Class methods are left out. */
function splitRoutines(source: string): { routines: Routine[]; main: string[] } {
  const routines: Routine[] = [];
  const main: string[] = [];
  let current: Routine | null = null;
  let inClass = false;
  for (const raw of source.split('\n')) {
    const code = codeOf(raw);
    if (!code) continue;
    if (/^CLASS\s+[A-Za-z_]/i.test(code)) inClass = true;
    if (inClass) {
      if (/^ENDCLASS\b/i.test(code)) inClass = false;
      main.push(code); // a method may call a routine
      continue;
    }
    const header = code.match(/^(PROCEDURE|FUNCTION)\s+([A-Za-z_]\w*)\s*(?:\((.*?)\))?/i);
    if (header) {
      current = { kind: header[1].toUpperCase() as Routine['kind'], name: header[2], params: header[3] ?? '', body: [] };
      routines.push(current);
    } else if (/^END(?:PROCEDURE|FUNCTION)\b/i.test(code)) {
      current = null;
    } else {
      (current?.body ?? main).push(code);
    }
  }
  return { routines, main };
}

const mentions = (code: string[], name: string) => {
  const word = new RegExp(`\\b${name}\\b`, 'i');
  return code.some((line) => word.test(line));
};

const SAMPLE_VALUE: Record<string, string> = {
  INTEGER: '5',
  REAL: '2.5',
  STRING: '"Sam"',
  CHAR: "'A'",
  BOOLEAN: 'TRUE',
};

/** `Main()`, or `Area(5, 2.5)` with a value of each parameter's type. */
function exampleCall(r: Routine): string {
  const args: string[] = [];
  let pending: string[] = [];
  // `A, B : INTEGER` gives both the type that follows.
  for (const part of r.params.split(',').map((p) => p.trim().replace(/^(?:BYREF|BYVAL)\s+/i, ''))) {
    if (!part) continue;
    const [name, type] = part.split(':').map((s) => s.trim());
    pending.push(name);
    if (!type) continue;
    args.push(...pending.map((n) => SAMPLE_VALUE[type.toUpperCase()] ?? n));
    pending = [];
  }
  const call = `${r.name}(${[...args, ...pending].join(', ')})`;
  return r.kind === 'FUNCTION' ? `OUTPUT ${call}` : `CALL ${call}`;
}

/** Routines that nothing reachable from the main program ever calls. */
export function neverCalledNotice(source: string): RunNotice | null {
  const { routines, main } = splitRoutines(source);
  const reached = new Set<Routine>();
  const queue = [main];
  while (queue.length) {
    const code = queue.pop()!;
    for (const r of routines) {
      if (reached.has(r) || !mentions(code, r.name)) continue;
      reached.add(r);
      queue.push(r.body);
    }
  }
  const unused = routines.filter((r) => !reached.has(r));
  if (!unused.length) return null;

  // Name where to start: Main calls the others, so only Main needs a CALL.
  const entries = unused.filter((r) => !unused.some((other) => other !== r && mentions(other.body, r.name)));
  const starts = entries.length ? entries : [unused.find((r) => /^main$/i.test(r.name)) ?? unused[0]];
  const names = starts.map((r) => r.name);
  const listed = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  const it = names.length > 1 ? 'them' : 'it';
  return {
    id: 'never_called',
    text:
      `You defined ${listed} but never called ${it}, so nothing was printed.\n` +
      `Add ${exampleCall(starts[0])} on a new line at the end of your program.`,
  };
}

/** The last variable the main program stored something in or read, for an OUTPUT example. */
function lastVariable(main: string[]): string | null {
  for (let i = main.length - 1; i >= 0; i--) {
    const m =
      main[i].match(/^([A-Za-z_]\w*)\s*(?:<-|←|=)/) ?? main[i].match(/^INPUT\s+([A-Za-z_]\w*)\s*(?:,|$)/i);
    if (m) return m[1];
  }
  return null;
}

/**
 * The program finished and printed nothing. Said out loud, because an empty
 * terminal reads as "Run is broken" and students keep pressing it.
 */
export function noOutputNotice(source: string): RunNotice {
  const { routines, main } = splitRoutines(source);
  const all = [...main, ...routines.flatMap((r) => r.body)];
  const text = (() => {
    if (!all.length) return 'There is no code to run yet, only comments or blank lines.';
    if (all.some((line) => /\b(?:OUTPUT|PRINT)\b/i.test(line)))
      return (
        'Your program ran, but it never reached an OUTPUT line.\n' +
        'Check the IF or loop around OUTPUT: its condition was not true this time.'
      );
    if (all.some((line) => /^(?:WRITEFILE|PUTRECORD)\b/i.test(line)))
      return 'Your program ran. It wrote to a file and printed nothing here.\nAdd an OUTPUT line to see something in the terminal.';
    const name = lastVariable(main);
    return (
      'Your program ran, but it has no OUTPUT line, so there is nothing to show.\n' +
      `Add one at the end, for example: OUTPUT ${name ?? '"Hello"'}`
    );
  })();
  return { id: 'no_output', text };
}

/** Notes for a run that ended without an error, most useful first. */
export function runNotices(source: string, printedAnything: boolean): RunNotice[] {
  const notices: RunNotice[] = [];
  if (!printedAnything) {
    notices.push(neverCalledNotice(source) ?? noOutputNotice(source));
  }
  const chained = firstChainedComparison(source.split('\n'));
  if (chained) {
    notices.push({ id: 'chained_comparison', text: `Line ${chained.line}: ${chainedComparisonMessage(chained)}` });
  }
  return notices;
}
