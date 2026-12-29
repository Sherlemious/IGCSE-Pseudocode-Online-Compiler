/**
 * The question offered inside the playground after a first clean run. Each one
 * is a short wording of an easy bank question; Check runs that question's own
 * tests, found by its title.
 */
import { withoutComments } from '@/modules/learn/codeText';
import { matchMistake } from '../mistakeQuestions';

export interface EditorQuestion {
  /** The bank question whose tests are run. */
  title: string;
  /** Opened in its own playground tab. */
  fileName: string;
  ask: string;
  exampleInput: string;
  exampleOutput: string;
  starter: string;
  /** Shown after a failed check. */
  hint: string;
}

export const EDITOR_QUESTIONS = {
  sum: {
    title: 'Sum of Two Numbers',
    fileName: 'question-sum.pseudo',
    ask: 'Read two whole numbers and output their sum.',
    exampleInput: '5\n3',
    exampleOutput: '8',
    starter: 'DECLARE A : INTEGER\nDECLARE B : INTEGER\n\nINPUT A\nINPUT B\n\n// Output the sum of A and B\n',
    hint: 'One OUTPUT line is enough. It can hold a calculation, not only a variable.',
  },
  receipt: {
    title: 'Receipt Line',
    fileName: 'question-receipt.pseudo',
    ask: 'Read an item name and a price. Output them on one line, like Pencil: 3.',
    exampleInput: 'Pencil\n3',
    exampleOutput: 'Pencil: 3',
    starter:
      'DECLARE Item : STRING\nDECLARE Price : INTEGER\n\nINPUT Item\nINPUT Price\n\n// Output the item, a colon, a space and the price\n',
    hint: 'Separate the items with commas. The colon and the space go inside quotes: ": ".',
  },
  absolute: {
    title: 'Absolute Value',
    fileName: 'question-absolute.pseudo',
    ask: 'Read a whole number and output it without its minus sign.',
    exampleInput: '-5',
    exampleOutput: '5',
    starter:
      'DECLARE N : INTEGER\n\nINPUT N\n\nIF N < 0 THEN\n    // Output the positive version of N\nELSE\n    OUTPUT N\nENDIF\n',
    hint: 'Multiplying a negative number by -1 makes it positive.',
  },
  countdown: {
    title: 'Count Down',
    fileName: 'question-countdown.pseudo',
    ask: 'Read a number N. Output every number from N down to 1, each on its own line.',
    exampleInput: '3',
    exampleOutput: '3\n2\n1',
    starter: 'DECLARE N : INTEGER\nDECLARE i : INTEGER\n\nINPUT N\n\n// Write a FOR loop that counts down from N to 1\n',
    hint: 'FOR i <- N TO 1 STEP -1 counts down. Finish the loop with NEXT i.',
  },
  ends: {
    title: 'Ends of a List',
    fileName: 'question-list.pseudo',
    ask: 'Read six whole numbers into an array. Output the first one, then the last one.',
    exampleInput: '4\n8\n1\n1\n1\n9',
    exampleOutput: '4\n9',
    starter:
      'DECLARE Values : ARRAY[1:6] OF INTEGER\nDECLARE i : INTEGER\n\nFOR i <- 1 TO 6\n    INPUT Values[i]\nNEXT i\n\n// Output the first value, then the last value\n',
    hint: 'This array starts at 1, so the first value is Values[1].',
  },
  oddEven: {
    title: 'Odd or Even Function',
    fileName: 'question-odd-even.pseudo',
    ask: 'Finish the function so that it returns "Even" for an even number and "Odd" for an odd one.',
    exampleInput: '7',
    exampleOutput: 'Odd',
    starter:
      'DECLARE A : INTEGER\n\nFUNCTION Odds(X : INTEGER) RETURNS STRING\n    // Return "Even" or "Odd"\nENDFUNCTION\n\nINPUT A\nOUTPUT Odds(A)\n',
    hint: 'MOD(X, 2) is the remainder after dividing by 2. It is 0 for an even number.',
  },
} satisfies Record<string, EditorQuestion>;

export type PickedBy = 'mistake' | 'program' | 'default';

/** First line of the program a first visit starts with: running it says nothing about level. */
const WELCOME_LINE = '// Welcome!';

function withoutStrings(code: string): string {
  return code.replace(/"[^"\n]*"/g, '""');
}

/** The mistake they just fixed, else the hardest thing their program uses, else a first question. */
export function pickEditorQuestion(
  code: string,
  mistake: { hintId: string; detail: string | null } | null,
): { question: EditorQuestion; pickedBy: PickedBy } {
  const matched = matchMistake(mistake?.hintId ?? null, mistake?.detail ?? null);
  const forMistake = matched && Object.values(EDITOR_QUESTIONS).find((q) => q.title === matched.title);
  if (forMistake) return { question: forMistake, pickedBy: 'mistake' };

  if (!code.trimStart().startsWith(WELCOME_LINE)) {
    const program = withoutStrings(withoutComments(code));
    const uses = (words: string) => new RegExp(`\\b(?:${words})\\b`, 'i').test(program);
    if (uses('FUNCTION|PROCEDURE')) return { question: EDITOR_QUESTIONS.oddEven, pickedBy: 'program' };
    if (uses('ARRAY')) return { question: EDITOR_QUESTIONS.ends, pickedBy: 'program' };
    if (uses('FOR|WHILE|REPEAT')) return { question: EDITOR_QUESTIONS.countdown, pickedBy: 'program' };
    if (uses('IF|CASE')) return { question: EDITOR_QUESTIONS.absolute, pickedBy: 'program' };
  }
  return { question: EDITOR_QUESTIONS.sum, pickedBy: 'default' };
}
