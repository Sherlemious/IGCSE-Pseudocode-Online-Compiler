import type { ProgramTest } from '../lineProgram';

/**
 * "Find the errors": a short program with mistakes planted in it, like the Paper 2
 * question that asks for the line numbers and the corrected lines. All of them are
 * written for this page.
 */
export interface PlantedError {
  /** 1-based. */
  line: number;
  /** What the student sees on that line instead. */
  wrong: string;
  /** Shown once it is fixed, or with the answer. */
  why: string;
}

export interface FindErrorsTask {
  id: string;
  title: string;
  /** What the program is supposed to do. */
  goal: string;
  /** The correct program. */
  lines: readonly string[];
  errors: readonly PlantedError[];
  tests: readonly ProgramTest[];
}

export const FIND_ERRORS_TASKS: readonly FindErrorsTask[] = [
  {
    id: 'count-passes',
    title: 'Count the passes',
    goal: 'Reads 5 marks and outputs how many are 50 or more.',
    lines: [
      'DECLARE Count : INTEGER',
      'DECLARE Mark : INTEGER',
      'DECLARE i : INTEGER',
      'Count <- 0',
      'FOR i <- 1 TO 5',
      '    INPUT Mark',
      '    IF Mark >= 50 THEN',
      '        Count <- Count + 1',
      '    ENDIF',
      'NEXT i',
      'OUTPUT "Passes: ", Count',
    ],
    errors: [
      { line: 4, wrong: 'Count <- 1', why: 'A counter starts at 0, because nothing has been counted yet.' },
      { line: 7, wrong: '    IF Mark > 50 THEN', why: '"50 or more" includes 50, so it needs >=.' },
      { line: 8, wrong: '        Count <- Count + Mark', why: 'A counter goes up by 1. Adding the mark makes it a total.' },
    ],
    tests: [
      { inputs: ['50', '40', '90', '10', '65'], output: 'Passes: 3' },
      { inputs: ['1', '2', '3', '4', '5'], output: 'Passes: 0' },
    ],
  },
  {
    id: 'largest',
    title: 'Largest number',
    goal: 'Reads 4 numbers and outputs the largest. It also has to work when they are all negative.',
    lines: [
      'DECLARE Number : INTEGER',
      'DECLARE Largest : INTEGER',
      'DECLARE i : INTEGER',
      'INPUT Number',
      'Largest <- Number',
      'FOR i <- 2 TO 4',
      '    INPUT Number',
      '    IF Number > Largest THEN',
      '        Largest <- Number',
      '    ENDIF',
      'NEXT i',
      'OUTPUT Largest',
    ],
    errors: [
      { line: 5, wrong: 'Largest <- 0', why: 'With only negative numbers, 0 would win. Start with the first number.' },
      { line: 8, wrong: '    IF Number < Largest THEN', why: 'A new largest is greater than the old one. With < this finds the smallest.' },
      { line: 9, wrong: '        Number <- Largest', why: 'The variable on the left changes. Largest is the one to update.' },
      { line: 12, wrong: 'OUTPUT Number', why: 'Number holds the last input, not the largest.' },
    ],
    tests: [
      { inputs: ['3', '9', '2', '5'], output: '9' },
      { inputs: ['-8', '-3', '-5', '-4'], output: '-3' },
    ],
  },
  {
    id: 'average',
    title: 'Average temperature',
    goal: 'Reads 3 temperatures and outputs their average.',
    lines: [
      'DECLARE Temp : REAL',
      'DECLARE Total : REAL',
      'DECLARE Average : REAL',
      'DECLARE i : INTEGER',
      'Total <- 0',
      'FOR i <- 1 TO 3',
      '    INPUT Temp',
      '    Total <- Total + Temp',
      'NEXT i',
      'Average <- Total / 3',
      'OUTPUT "Average: ", Average',
    ],
    errors: [
      { line: 6, wrong: 'FOR i <- 0 TO 3', why: '0 TO 3 goes round four times. There are 3 temperatures.' },
      { line: 8, wrong: '    Total <- Temp', why: 'This replaces the total each time. Add to what is already there.' },
      { line: 10, wrong: 'Average <- Total * 3', why: 'An average is the total divided by how many there are.' },
    ],
    tests: [
      { inputs: ['10', '20', '33'], output: 'Average: 21' },
      { inputs: ['-2', '0', '5'], output: 'Average: 1' },
    ],
  },
  {
    id: 'validate-age',
    title: 'Check an age',
    goal: 'Keeps asking until the age is from 0 to 120, then outputs it.',
    lines: [
      'DECLARE Age : INTEGER',
      'INPUT Age',
      'WHILE Age < 0 OR Age > 120 DO',
      '    OUTPUT "Try again"',
      '    INPUT Age',
      'ENDWHILE',
      'OUTPUT "Age: ", Age',
    ],
    errors: [
      { line: 3, wrong: 'WHILE Age < 0 AND Age > 120 DO', why: 'No number is below 0 and above 120 at once. Either one is enough, so it is OR.' },
      { line: 5, wrong: '    OUTPUT Age', why: 'Without a new INPUT the age never changes, and the loop never ends.' },
      { line: 6, wrong: 'NEXT Age', why: 'A WHILE loop ends with ENDWHILE. NEXT closes a FOR loop.' },
    ],
    tests: [
      { inputs: ['130', '-4', '15'], output: 'Try again\nTry again\nAge: 15' },
      { inputs: ['120'], output: 'Age: 120' },
    ],
  },
  {
    id: 'ticket-price',
    title: 'Ticket price',
    goal: 'Under 5 is free, 5 to 15 costs 4, and 16 or over costs 9.',
    lines: [
      'DECLARE Age : INTEGER',
      'DECLARE Price : INTEGER',
      'INPUT Age',
      'IF Age < 5 THEN',
      '    Price <- 0',
      'ELSE',
      '    IF Age <= 15 THEN',
      '        Price <- 4',
      '    ELSE',
      '        Price <- 9',
      '    ENDIF',
      'ENDIF',
      'OUTPUT "Price: ", Price',
    ],
    errors: [
      { line: 2, wrong: 'DECLARE Price = INTEGER', why: 'DECLARE uses a colon between the name and the type.' },
      { line: 4, wrong: 'IF Age <= 5 THEN', why: 'A child of 5 has to pay. "Under 5" does not include 5.' },
      { line: 7, wrong: '    IF Age < 15 THEN', why: 'A 15-year-old still pays 4, so it needs <=.' },
      { line: 13, wrong: 'OUTPUT "Price: " Price', why: 'Items in an OUTPUT are separated by commas.' },
    ],
    tests: [
      { inputs: ['4'], output: 'Price: 0' },
      { inputs: ['5'], output: 'Price: 4' },
      { inputs: ['15'], output: 'Price: 4' },
      { inputs: ['16'], output: 'Price: 9' },
    ],
  },
  {
    id: 'linear-search',
    title: 'Search a list',
    goal: 'Reads 4 names into an array, then a name to look for. Outputs "Found" or "Not found".',
    lines: [
      'DECLARE Names : ARRAY[1:4] OF STRING',
      'DECLARE Target : STRING',
      'DECLARE Found : BOOLEAN',
      'DECLARE i : INTEGER',
      'FOR i <- 1 TO 4',
      '    INPUT Names[i]',
      'NEXT i',
      'INPUT Target',
      'Found <- FALSE',
      'FOR i <- 1 TO 4',
      '    IF Names[i] = Target THEN',
      '        Found <- TRUE',
      '    ENDIF',
      'NEXT i',
      'IF Found = TRUE THEN',
      '    OUTPUT "Found"',
      'ELSE',
      '    OUTPUT "Not found"',
      'ENDIF',
    ],
    errors: [
      { line: 1, wrong: 'DECLARE Names : ARRAY[4] OF STRING', why: 'An array needs its first and last index: ARRAY[1:4].' },
      { line: 9, wrong: 'Found <- TRUE', why: 'Nothing has been found yet, so the flag starts as FALSE.' },
      { line: 10, wrong: 'FOR i <- 1 TO 3', why: 'This never looks at the last name in the array.' },
      { line: 11, wrong: '    IF Names[1] = Target THEN', why: 'It has to compare the name at position i, not the first one every time.' },
    ],
    tests: [
      { inputs: ['Ali', 'Zoe', 'Sam', 'Mia', 'Mia'], output: 'Found' },
      { inputs: ['Ali', 'Zoe', 'Sam', 'Mia', 'Zoe'], output: 'Found' },
      { inputs: ['Ali', 'Zoe', 'Sam', 'Mia', 'Leo'], output: 'Not found' },
    ],
  },
  {
    id: 'count-letter',
    title: 'Count a letter',
    goal: 'Outputs how many times the letter "a" is in a word typed in lower case.',
    lines: [
      'DECLARE Word : STRING',
      'DECLARE Count : INTEGER',
      'DECLARE i : INTEGER',
      'Count <- 0',
      'INPUT Word',
      'FOR i <- 1 TO LENGTH(Word)',
      '    IF SUBSTRING(Word, i, 1) = "a" THEN',
      '        Count <- Count + 1',
      '    ENDIF',
      'NEXT i',
      'OUTPUT Count',
    ],
    errors: [
      { line: 6, wrong: 'FOR i <- 2 TO LENGTH(Word)', why: 'The first letter is at position 1, so this skips it.' },
      { line: 7, wrong: '    IF SUBSTRING(Word, 1, i) = "a" THEN', why: 'The start comes first, then how many letters to take: 1.' },
      { line: 9, wrong: '    END IF', why: 'ENDIF is one word.' },
      { line: 11, wrong: 'OUTPUT i', why: 'i is the loop counter. The answer is in Count.' },
    ],
    tests: [
      { inputs: ['banana'], output: '3' },
      { inputs: ['apple'], output: '1' },
      { inputs: ['sky'], output: '0' },
    ],
  },
  {
    id: 'area-function',
    title: 'Area of a rectangle',
    goal: 'A function works out the area. The main program reads two sides and outputs it.',
    lines: [
      'FUNCTION Area(Length : INTEGER, Width : INTEGER) RETURNS INTEGER',
      '    RETURN Length * Width',
      'ENDFUNCTION',
      'DECLARE A : INTEGER',
      'DECLARE B : INTEGER',
      'INPUT A',
      'INPUT B',
      'OUTPUT "Area: ", Area(A, B)',
    ],
    errors: [
      { line: 2, wrong: '    OUTPUT Length * Width', why: 'A function gives its answer back with RETURN.' },
      { line: 3, wrong: 'ENDPROCEDURE', why: 'A FUNCTION ends with ENDFUNCTION.' },
      { line: 8, wrong: 'OUTPUT "Area: ", Area(A)', why: 'The function has two parameters, so it needs two values.' },
    ],
    tests: [
      { inputs: ['3', '4'], output: 'Area: 12' },
      { inputs: ['7', '2'], output: 'Area: 14' },
    ],
  },
];

/** The program as the student first sees it. */
export function plantedLines(task: FindErrorsTask): string[] {
  return task.lines.map((line, i) => task.errors.find((e) => e.line === i + 1)?.wrong ?? line);
}
