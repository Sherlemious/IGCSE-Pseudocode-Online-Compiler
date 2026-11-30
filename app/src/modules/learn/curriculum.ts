import { ALEVEL_COURSE_ID, COURSE_ID, type LearnCourse } from './types';
import { ALEVEL_9618 } from './curriculum/alevel';
import { level4 } from './curriculum/level4';
import { level5 } from './curriculum/level5';
import { level6 } from './curriculum/level6';
import { level7 } from './curriculum/level7';
import { level8 } from './curriculum/level8';
import { level9 } from './curriculum/level9';
import { level10 } from './curriculum/level10';
import { drill1 } from './curriculum/drill1';
import { drill2 } from './curriculum/drill2';
import { drill3 } from './curriculum/drill3';

export { ALEVEL_9618 };

export function courseById(id: string): LearnCourse | null {
  if (id === COURSE_ID) return IGCSE_PAPER_2;
  if (id === ALEVEL_COURSE_ID) return ALEVEL_9618;
  return null;
}

export const IGCSE_PAPER_2: LearnCourse = {
  id: COURSE_ID,
  basePath: '/learn',
  kicker: 'IGCSE 0478 / 0984 / 2210 · Paper 2',
  title: 'IGCSE & O Level Paper 2 Path',
  subtitle:
    'Ten syllabus levels, plus three optional drills on the mistakes students make right now: exact lines, formulas, and arrays that start at 1. No videos — you write, run, and check in the compiler.',
  completeNote:
    'All thirteen levels done. Rewrite a Paper 2 algorithm on paper next — the hall will not show a syntax error.',
  otherPath: {
    href: '/learn/9618',
    label: 'Too easy? The AS & A Level 9618 path starts at records.',
  },
  levels: [
    {
      number: 1,
      slug: '1',
      name: 'Run',
      hours: '1',
      leaveWith: 'OUTPUT, comments, and <- not =',
      syllabus: '8.1.3',
      free: true,
      playable: true,
      lessons: [
        {
          id: '1.1',
          slug: 'output',
          title: 'OUTPUT a string',
          type: 'run',
          minutes: 4,
          why: 'The examiner only sees what the algorithm prints. This lesson is one OUTPUT, so you can see that line before anything else is added.',
          docsAnchor: 'first-program',
          body: `The program on the right is already written. You do not start from a blank page.

**OUTPUT** means “show this”. The words inside the quotes are exactly what appears. Nothing else on that line is printed.

1. Press **Run**. The screen should show \`Hello, World!\`
2. Press **Check**. Check compares that line with the answer for this lesson. When it matches, you are done.

Write **OUTPUT** in capitals, the way the exam does. Keep the quotes. Do not add brackets.`,
          trap: 'Do not write `print()` or `console.log`. Those are Python / JavaScript — use OUTPUT.',
          starterCode: `OUTPUT "Hello, World!"`,
          solutionCode: `OUTPUT "Hello, World!"`,
          expectedOutput: 'Hello, World!',
          playable: true,
        },
        {
          id: '1.2',
          slug: 'comments',
          title: 'Comments and indentation',
          type: 'run',
          minutes: 3,
          why: 'Comments do not score marks, but indentation is how a marker sees which lines sit inside a loop or IF.',
          docsAnchor: 'general',
          body: `Everything after \`//\` is ignored until the end of the line.

Indentation is recommended, not enforced here. On paper, indent the body of every IF and loop so the marker can see the block.`,
          starterCode: `// This line is ignored
OUTPUT "Ready"`,
          solutionCode: `// This line is ignored
OUTPUT "Ready"`,
          expectedOutput: 'Ready',
          playable: true,
        },
        {
          id: '1.3',
          slug: 'assignment',
          title: 'Assignment is <-',
          type: 'mutate',
          minutes: 5,
          why: 'Cambridge assignment is <- . The = sign is comparison. Using the wrong one is a silent mark loss on paper.',
          docsAnchor: 'first-program',
          body: `This program runs, but it uses \`=\` to store 42. That is allowed in this compiler as a convenience. **The paper wants** \`<-\`.

Change the assignment to \`Score <- 42\`. Output must stay the same.`,
          trap: '`Score = 42` looks like Python or maths. In IGCSE pseudocode, `=` means “is equal to” inside an IF.',
          starterCode: `DECLARE Score : INTEGER
Score = 42
OUTPUT "Your score is ", Score`,
          solutionCode: `DECLARE Score : INTEGER
Score <- 42
OUTPUT "Your score is ", Score`,
          expectedOutput: 'Your score is 42',
          mustContain: ['<-'],
          playable: true,
        },
        {
          id: '1.5',
          slug: 'output-values',
          title: 'OUTPUT a number and text',
          type: 'run',
          minutes: 4,
          why: 'Paper 2 prints stored values as well as words. A comma puts them on the same line.',
          docsAnchor: 'first-program',
          body: `OUTPUT can print a value you stored, not only words in quotes.

\`Score\` is the number 42. \`"Score: "\` is text. The comma joins them on **one** line. The comma does not add a space — the space sits inside the quotes.

Press **Run**. You should see two lines:

\`42\`
\`Score: 42\`

The first line is the number on its own. The second line is the words, then the same number. Then press **Check**.`,
          trap: 'The comma does not insert a space. Put the space inside the string: `"Score: "`.',
          starterCode: `DECLARE Score : INTEGER
Score <- 42
OUTPUT Score
OUTPUT "Score: ", Score`,
          solutionCode: `DECLARE Score : INTEGER
Score <- 42
OUTPUT Score
OUTPUT "Score: ", Score`,
          expectedOutput: '42\nScore: 42',
          playable: true,
        },
        {
          id: '1.6',
          slug: 'output-fix',
          title: 'Fix the OUTPUT order',
          type: 'mutate',
          minutes: 4,
          why: 'Sequence is top to bottom. Swap two OUTPUT lines and the examiner sees a different algorithm.',
          body: `This program prints the three words in the wrong order. Rearrange the **OUTPUT** lines so it prints:

\`Ready\`
\`Set\`
\`Go\`

Do not add extra lines.`,
          starterCode: `OUTPUT "Go"
OUTPUT "Ready"
OUTPUT "Set"`,
          solutionCode: `OUTPUT "Ready"
OUTPUT "Set"
OUTPUT "Go"`,
          expectedOutput: 'Ready\nSet\nGo',
          playable: true,
        },
        {
          id: '1.4',
          slug: 'boss',
          title: 'Boss: three OUTPUT lines',
          type: 'mutate',
          minutes: 4,
          why: 'A short algorithm is still a sequence: line 1, then line 2, then line 3.',
          body: `Add a third **OUTPUT** so the program prints exactly:

\`IGCSE\`
\`Computer Science\`
\`Paper 2\``,
          starterCode: `OUTPUT "IGCSE"
OUTPUT "Computer Science"`,
          solutionCode: `OUTPUT "IGCSE"
OUTPUT "Computer Science"
OUTPUT "Paper 2"`,
          expectedOutput: 'IGCSE\nComputer Science\nPaper 2',
          mustContain: ['Paper 2'],
          playable: true,
        },
      ],
    },
    {
      number: 2,
      slug: '2',
      name: 'Values',
      hours: '2',
      leaveWith: 'DECLARE, types, BOOLEAN, arithmetic, DIV and MOD',
      syllabus: '8.1.1–8.1.2, 8.1.4f',
      free: true,
      playable: true,
      lessons: [
        {
          id: '2.1',
          slug: 'declare',
          title: 'DECLARE a variable',
          type: 'run',
          minutes: 4,
          why: 'Examiners expect identifiers named before they are used. DECLARE Name : TYPE is the Cambridge form.',
          docsAnchor: 'declaring',
          body: `Write **DECLARE**, the name, a colon, and the type. Then assign with \`<-\` and OUTPUT the value.

Variable names are case-sensitive here. Pick clear names — \`Counter\` not \`c\`.`,
          starterCode: `DECLARE Counter : INTEGER
Counter <- 0
OUTPUT Counter`,
          solutionCode: `DECLARE Counter : INTEGER
Counter <- 0
OUTPUT Counter`,
          expectedOutput: '0',
          playable: true,
        },
        {
          id: '2.2',
          slug: 'types',
          title: 'Pick the data type',
          type: 'quiz',
          minutes: 4,
          why: 'The syllabus names five types. Using REAL for a count, or STRING for TRUE/FALSE, is a common Paper 2 slip.',
          docsAnchor: 'data-types',
          body: `Cambridge types:

- **INTEGER** — whole numbers
- **REAL** — decimals
- **CHAR** — one character in single quotes
- **STRING** — text in double quotes
- **BOOLEAN** — TRUE or FALSE`,
          quiz: [
            {
              prompt: 'A student’s full name should be declared as which type?',
              options: [
                { id: 'int', label: 'INTEGER' },
                { id: 'str', label: 'STRING' },
                { id: 'char', label: 'CHAR' },
              ],
              correctId: 'str',
              explanation: 'A name is text of more than one character, so STRING. CHAR is a single letter only.',
            },
            {
              prompt: 'The number of tickets sold (0, 1, 2, …) should be:',
              options: [
                { id: 'int', label: 'INTEGER' },
                { id: 'real', label: 'REAL' },
                { id: 'bool', label: 'BOOLEAN' },
              ],
              correctId: 'int',
              explanation: 'Counts are whole numbers. REAL is for values that may have a decimal part.',
            },
            {
              prompt: 'A flag Found that is either TRUE or FALSE should be:',
              options: [
                { id: 'str', label: 'STRING' },
                { id: 'int', label: 'INTEGER' },
                { id: 'bool', label: 'BOOLEAN' },
              ],
              correctId: 'bool',
              explanation: 'Flags and Found/Swapped markers are BOOLEAN. Do not store "TRUE" as a STRING.',
            },
          ],
          playable: true,
        },
        {
          id: '2.7',
          slug: 'real-integer',
          title: 'INTEGER vs REAL',
          type: 'quiz',
          minutes: 4,
          why: 'A count is INTEGER. A measurement that may have a decimal part is REAL. Mixing them is a type mark loss.',
          docsAnchor: 'data-types',
          body: `**INTEGER** is a whole number (including negatives and zero). **REAL** can have a fractional part.

\`DIV\` and \`MOD\` are for INTEGER. \`/\` is real division.`,
          quiz: [
            {
              prompt: 'A temperature stored as 36.6 should be declared as:',
              options: [
                { id: 'int', label: 'INTEGER' },
                { id: 'real', label: 'REAL' },
                { id: 'str', label: 'STRING' },
              ],
              correctId: 'real',
              explanation: '36.6 has a decimal part, so REAL. INTEGER would drop the .6.',
            },
            {
              prompt: 'How many students are in a class? That count should be:',
              options: [
                { id: 'int', label: 'INTEGER' },
                { id: 'real', label: 'REAL' },
                { id: 'char', label: 'CHAR' },
              ],
              correctId: 'int',
              explanation: 'You cannot have 0.5 of a student. Counts use INTEGER.',
            },
            {
              prompt: '`10 / 4` in IGCSE is real division. The INTEGER version of “how many whole groups of 4” is:',
              options: [
                { id: 'div', label: '10 DIV 4  →  2' },
                { id: 'mod', label: '10 MOD 4  →  2' },
                { id: 'same', label: '10 / 4 is already INTEGER' },
              ],
              correctId: 'div',
              explanation: 'DIV is integer division (2). MOD is the remainder (2 as well, coincidentally). / is 2.5.',
            },
          ],
          playable: true,
        },
        {
          id: '2.6',
          slug: 'arithmetic',
          title: 'Arithmetic and brackets',
          type: 'run',
          minutes: 5,
          why: '* and / bind tighter than + and -. Brackets are how you force the paper’s order.',
          docsAnchor: 'arithmetic',
          body: `\`3 + 4 * 2\` is **11**, not 14 — multiply first.

Output two lines:

1. \`3 + 4 * 2\`  (should be 11)
2. \`(3 + 4) * 2\`  (should be 14)`,
          trap: 'Do not write `**` for powers. IGCSE uses `^` for exponent, and * for multiply.',
          starterCode: `OUTPUT 3 + 4 * 2
OUTPUT (3 + 4) * 2`,
          solutionCode: `OUTPUT 3 + 4 * 2
OUTPUT (3 + 4) * 2`,
          expectedOutput: '11\n14',
          playable: true,
        },
        {
          id: '2.8',
          slug: 'boolean',
          title: 'BOOLEAN is TRUE or FALSE',
          type: 'run',
          minutes: 4,
          why: 'Found, Swapped and Flag are BOOLEAN. OUTPUT prints TRUE or FALSE — not the strings "TRUE" / "FALSE".',
          docsAnchor: 'data-types',
          body: `Declare a **BOOLEAN**, assign **TRUE** or **FALSE**, then OUTPUT it.

This program should print:

\`TRUE\`
\`FALSE\``,
          trap: 'Do not store `"TRUE"` as a STRING. BOOLEAN uses the keywords TRUE and FALSE with no quotes.',
          starterCode: `DECLARE Flag : BOOLEAN
Flag <- TRUE
OUTPUT Flag
Flag <- FALSE
OUTPUT Flag`,
          solutionCode: `DECLARE Flag : BOOLEAN
Flag <- TRUE
OUTPUT Flag
Flag <- FALSE
OUTPUT Flag`,
          expectedOutput: 'TRUE\nFALSE',
          mustContain: ['BOOLEAN'],
          playable: true,
        },
        {
          id: '2.3',
          slug: 'constant',
          title: 'CONSTANT never changes',
          type: 'run',
          minutes: 3,
          why: 'A value that must not change during the run is a CONSTANT, not a variable you happen not to overwrite.',
          docsAnchor: 'constants',
          body: `Declare a constant with **CONSTANT Name <- value**. You cannot assign to it later.`,
          starterCode: `CONSTANT MaxSize <- 100
OUTPUT MaxSize`,
          solutionCode: `CONSTANT MaxSize <- 100
OUTPUT MaxSize`,
          expectedOutput: '100',
          playable: true,
        },
        {
          id: '2.4',
          slug: 'div-mod',
          title: 'DIV and MOD',
          type: 'run',
          minutes: 5,
          why: 'Paper 2 likes integer division. DIV is how many times it fits; MOD is the remainder. / is real division.',
          docsAnchor: 'arithmetic',
          body: `\`10 DIV 3\` is **3**. \`10 MOD 3\` is **1**. \`10 / 3\` is **3.33…** — usually the wrong one for counts and traces.

Run this, then Check.`,
          trap: '`/` is not DIV. If the question says “how many whole groups”, use DIV.',
          starterCode: `OUTPUT 10 DIV 3
OUTPUT 10 MOD 3`,
          solutionCode: `OUTPUT 10 DIV 3
OUTPUT 10 MOD 3`,
          expectedOutput: '3\n1',
          playable: true,
        },
        {
          id: '2.9',
          slug: 'formula',
          title: 'Build the formula first',
          type: 'mutate',
          minutes: 6,
          why: 'The Celsius check is the one students fail most. Get the number 212 on the screen before INPUT is involved.',
          docsAnchor: 'arithmetic',
          body: `Celsius is already **100**. Store the Fahrenheit value with:

**F = C × 9 DIV 5 + 32**

Output the number alone. For 100 that is \`212\`.`,
          trap: '`100 * 9 / 5 + 32` also prints 212, and the paper still wants DIV. Do not print the word Fahrenheit.',
          starterCode: `DECLARE Celsius : INTEGER
DECLARE Fahrenheit : INTEGER
Celsius <- 100

// Fahrenheit <- (Celsius * 9) DIV 5 + 32
// OUTPUT Fahrenheit`,
          solutionCode: `DECLARE Celsius : INTEGER
DECLARE Fahrenheit : INTEGER
Celsius <- 100

Fahrenheit <- (Celsius * 9) DIV 5 + 32
OUTPUT Fahrenheit`,
          expectedOutput: '212',
          mustContain: ['DIV'],
          playable: true,
        },
        {
          id: '2.5',
          slug: 'boss',
          title: 'Boss: Celsius to Fahrenheit',
          type: 'grade',
          minutes: 8,
          why: 'A typical Easy arithmetic item: read a value, apply a formula with DIV, output an integer.',
          docsAnchor: 'arithmetic',
          body: `Read a Celsius temperature (integer). Convert with:

**F = C × 9 DIV 5 + 32**

Output the Fahrenheit value as an integer — **only the number**, no words like "degrees". Exam answers are marked on the value alone.

Example: input \`100\` → output \`212\` (just \`OUTPUT Fahrenheit\`).`,
          trap: 'Use DIV, not /. Parentheses: \`(Celsius * 9) DIV 5 + 32\`.',
          starterCode: `DECLARE Celsius : INTEGER
DECLARE Fahrenheit : INTEGER

INPUT Celsius

// apply the formula, then OUTPUT Fahrenheit`,
          solutionCode: `DECLARE Celsius : INTEGER
DECLARE Fahrenheit : INTEGER

INPUT Celsius

Fahrenheit <- (Celsius * 9) DIV 5 + 32

OUTPUT Fahrenheit`,
          tests: [
            { inputs: ['0'], expectedOutput: '32' },
            { inputs: ['100'], expectedOutput: '212' },
            { inputs: ['20'], expectedOutput: '68' },
            { inputs: ['-10'], expectedOutput: '14' },
            { inputs: ['37'], expectedOutput: '98' },
          ],
          playable: true,
        },
      ],
    },
    {
      number: 3,
      slug: '3',
      name: 'Input',
      hours: '2',
      leaveWith: 'IPO: INPUT → process → OUTPUT',
      syllabus: '8.1.3, 7.2',
      free: true,
      playable: true,
      lessons: [
        {
          id: '3.1',
          slug: 'input',
          title: 'INPUT a value',
          type: 'grade',
          minutes: 5,
          why: 'Most Paper 2 algorithms start by reading data. INPUT pauses until a value is provided.',
          docsAnchor: 'first-input',
          body: `**INPUT Name** reads a value into \`Name\`. An optional prompt string after a comma is shown above the field.

Run it and type a name, or press **Check** — hidden tests feed the input for you.`,
          starterCode: `DECLARE Name : STRING
INPUT Name, "What is your name? "
OUTPUT "Hello, ", Name, "!"`,
          solutionCode: `DECLARE Name : STRING
INPUT Name, "What is your name? "
OUTPUT "Hello, ", Name, "!"`,
          tests: [
            { inputs: ['Ada'], expectedOutput: 'Hello, Ada!' },
            { inputs: ['Bob'], expectedOutput: 'Hello, Bob!' },
          ],
          playable: true,
        },
        {
          id: '3.2',
          slug: 'sequence',
          title: 'Sequence matters',
          type: 'mutate',
          minutes: 5,
          why: 'Lines run top to bottom. Swap two lines and the output changes — that is the whole of sequence.',
          docsAnchor: 'io',
          body: `This program outputs \`-3\`. Change **one expression** so it outputs **3** instead.

Do not add extra OUTPUT lines.`,
          starterCode: `DECLARE A : INTEGER
DECLARE B : INTEGER
A <- 2
B <- 5
OUTPUT A - B`,
          solutionCode: `DECLARE A : INTEGER
DECLARE B : INTEGER
A <- 2
B <- 5
OUTPUT B - A`,
          expectedOutput: '3',
          playable: true,
        },
        {
          id: '3.3',
          slug: 'ipo',
          title: 'Label the IPO',
          type: 'quiz',
          minutes: 4,
          why: 'Before writing an algorithm, Cambridge wants the problem decomposed: inputs, processes, outputs.',
          body: `Read this snippet, then label each part:

\`\`\`
INPUT Length
INPUT Width
OUTPUT Length * Width
\`\`\``,
          quiz: [
            {
              prompt: 'What is the INPUT of this algorithm?',
              options: [
                { id: 'area', label: 'The area of a rectangle' },
                { id: 'two', label: 'Two numbers: Length and Width' },
                { id: 'mult', label: 'The * operator' },
              ],
              correctId: 'two',
              explanation: 'INPUT lines are the data that enters. Here that is Length and Width.',
            },
            {
              prompt: 'What is the PROCESS?',
              options: [
                { id: 'print', label: 'Printing a message' },
                { id: 'mult', label: 'Multiplying Length by Width' },
                { id: 'decl', label: 'Declaring the variables' },
              ],
              correctId: 'mult',
              explanation: 'The process is the calculation: Length * Width. OUTPUT is how the result is shown.',
            },
            {
              prompt: 'What is the OUTPUT?',
              options: [
                { id: 'prod', label: 'The product (the area)' },
                { id: 'len', label: 'Length only' },
                { id: 'prompt', label: 'A prompt asking for a name' },
              ],
              correctId: 'prod',
              explanation: 'OUTPUT Length * Width displays the product — the area, if Length and Width are sides of a rectangle.',
            },
          ],
          playable: true,
        },
        {
          id: '3.5',
          slug: 'double-it',
          title: 'INPUT, process, OUTPUT',
          type: 'grade',
          minutes: 6,
          why: 'The IPO skeleton: read a value, change it, print the result. Most Easy algorithms are this shape.',
          docsAnchor: 'first-input',
          body: `Read an integer. Output **twice** that integer.

Example: input \`7\` → output \`14\`.`,
          starterCode: `DECLARE N : INTEGER

INPUT N

// OUTPUT twice N`,
          solutionCode: `DECLARE N : INTEGER

INPUT N

OUTPUT N * 2`,
          tests: [
            { inputs: ['7'], expectedOutput: '14' },
            { inputs: ['0'], expectedOutput: '0' },
            { inputs: ['-3'], expectedOutput: '-6' },
            { inputs: ['50'], expectedOutput: '100' },
          ],
          playable: true,
        },
        {
          id: '3.6',
          slug: 'name-age',
          title: 'Two INPUTs, one sentence',
          type: 'grade',
          minutes: 6,
          why: 'Each INPUT reads one value. Two pieces of data means two INPUT lines, then one OUTPUT.',
          docsAnchor: 'io',
          body: `Read a **STRING** name, then an **INTEGER** age. Output one line:

\`Name is Age\`

Example: input \`Ada\` then \`36\` → \`Ada is 36\`.`,
          trap: 'Put spaces inside the strings: `" is "`. The comma between OUTPUT items does not add a space.',
          starterCode: `DECLARE Name : STRING
DECLARE Age : INTEGER

INPUT Name
INPUT Age

// OUTPUT Name is Age`,
          solutionCode: `DECLARE Name : STRING
DECLARE Age : INTEGER

INPUT Name
INPUT Age

OUTPUT Name, " is ", Age`,
          tests: [
            { inputs: ['Ada', '36'], expectedOutput: 'Ada is 36' },
            { inputs: ['Bob', '15'], expectedOutput: 'Bob is 15' },
            { inputs: ['Cyd', '0'], expectedOutput: 'Cyd is 0' },
            { inputs: ['Jo', '100'], expectedOutput: 'Jo is 100' },
          ],
          playable: true,
        },
        {
          id: '3.4',
          slug: 'boss',
          title: 'Boss: sum of two numbers',
          type: 'grade',
          minutes: 8,
          why: 'The 15-mark skeleton starts here: DECLARE, INPUT, process, OUTPUT. You will reuse this every later level.',
          docsAnchor: 'input',
          body: `Read two integers (separate lines) and output their sum.

Example: input \`5\` then \`3\` → output \`8\`.

Finish the starter.`,
          starterCode: `DECLARE A : INTEGER
DECLARE B : INTEGER

INPUT A
INPUT B

// OUTPUT the sum of A and B`,
          solutionCode: `DECLARE A : INTEGER
DECLARE B : INTEGER

INPUT A
INPUT B

OUTPUT A + B`,
          tests: [
            { inputs: ['5', '3'], expectedOutput: '8' },
            { inputs: ['10', '20'], expectedOutput: '30' },
            { inputs: ['-5', '3'], expectedOutput: '-2' },
            { inputs: ['0', '0'], expectedOutput: '0' },
            { inputs: ['999', '1'], expectedOutput: '1000' },
          ],
          playable: true,
        },
      ],
    },
    level4,
    level5,
    level6,
    level7,
    level8,
    level9,
    level10,
    // Optional side paths, drawn off level `branchOf` on the map. Kept last so
    // Next and Continue walk the syllabus first.
    drill1,
    drill2,
    drill3,
  ],
};

