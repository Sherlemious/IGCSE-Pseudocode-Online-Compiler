import { describe, expect, it } from 'vitest';
import { checkLessonCode } from './check';
import { looksLikeOwnProgram } from './programHandoff';
import type { LearnLesson } from './types';

const fileLesson: LearnLesson = {
  id: 't.files',
  slug: 'files',
  title: 'Read a seeded file',
  type: 'grade',
  minutes: 1,
  why: 'test',
  body: 'test',
  playable: true,
  solutionCode: '',
  tests: [
    {
      inputs: [],
      expectedOutput: 'Ada',
      initialFiles: { 'n.txt': 'Ada' },
    },
  ],
};

describe('checkLessonCode initialFiles', () => {
  it('seeds the autograder VFS so READFILE can see the file', async () => {
    const code = `DECLARE Line : STRING
OPENFILE "n.txt" FOR READ
READFILE "n.txt", Line
OUTPUT Line
CLOSEFILE "n.txt"`;
    const result = await checkLessonCode(fileLesson, code);
    expect(result.ok, result.message).toBe(true);
  });

  it('fails when expected output does not match', async () => {
    const result = await checkLessonCode(fileLesson, 'OUTPUT "Bob"');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('wrong_output');
  });
});

const celsius: LearnLesson = {
  id: 't.celsius',
  slug: 'celsius',
  title: 'Celsius',
  type: 'grade',
  minutes: 1,
  why: 'test',
  body: 'test',
  playable: true,
  tests: [
    { inputs: ['0'], expectedOutput: '32' },
    { inputs: ['100'], expectedOutput: '212' },
  ],
};

describe('checkLessonCode feedback', () => {
  it('says the program printed nothing, with the test input', async () => {
    const result = await checkLessonCode(celsius, 'DECLARE C : INTEGER\nINPUT C');
    expect(result.message).toContain('Test 1 (input `0`) failed');
    expect(result.message).toContain('printed nothing');
  });

  it('spots an answer fixed in the code instead of worked out from INPUT', async () => {
    const result = await checkLessonCode(celsius, 'DECLARE C : INTEGER\nINPUT C\nOUTPUT 32');
    expect(result.message).toContain('Test 2 (input `100`) failed');
    expect(result.message).toContain('same answer as an earlier test');
  });

  it('shows the friendly parse hint, not raw ANTLR text', async () => {
    const result = await checkLessonCode(celsius, 'INPUT C\nIF C > 0\n  OUTPUT C\nEND IF');
    expect(result.reason).toBe('runtime');
    expect(result.message).not.toMatch(/expecting \{|extraneous input|mismatched input/);
  });

  it('explains <- when the student assigned with =', async () => {
    const lesson: LearnLesson = { ...celsius, tests: undefined, expectedOutput: '42', mustContain: ['<-'] };
    const result = await checkLessonCode(lesson, 'DECLARE Score : INTEGER\nScore = 42\nOUTPUT Score');
    expect(result.message).toContain('`=` compares two values');
    expect(result.message).toContain('`<-` stores a value');
    expect(result.message).toContain('Score <- 42');
    expect(result.line).toBe(2);
    expect(result.fix?.text).toBe('Score <- 42');
    expect(result.fix?.original).toBe('Score = 42');
  });

  it('names a swapped OUTPUT order and the line to move', async () => {
    const lesson: LearnLesson = {
      ...celsius,
      tests: undefined,
      expectedOutput: 'Ready\nSet\nGo',
    };
    const result = await checkLessonCode(lesson, 'OUTPUT "Go"\nOUTPUT "Ready"\nOUTPUT "Set"');
    expect(result.reason).toBe('wrong_output');
    expect(result.message).toContain('Wrong order');
    expect(result.message).toContain('`Go`, `Ready`, then `Set`');
    expect(result.message).toContain('`Ready`, `Set`, then `Go`');
    expect(result.line).toBe(1);
  });

  it('names a lowercase word on the line that printed it', async () => {
    const lesson: LearnLesson = {
      ...celsius,
      tests: undefined,
      expectedOutput: 'Ready\nSet\nGo',
    };
    const result = await checkLessonCode(lesson, 'OUTPUT "Ready"\nOUTPUT "Set"\nOUTPUT "go"', { strict: true });
    expect(result.message).toBe('`go` should be `Go`.');
    expect(result.line).toBe(3);
  });

  it('names capitals when every word is lowercase but the order is right', async () => {
    const lesson: LearnLesson = {
      ...celsius,
      tests: undefined,
      expectedOutput: 'Ready\nSet\nGo',
    };
    const result = await checkLessonCode(lesson, 'OUTPUT "ready"\nOUTPUT "set"\nOUTPUT "go"', { strict: true });
    expect(result.message).toContain('need capitals');
    expect(result.message).toContain('`ready`, `set`, then `go`');
    expect(result.line).toBe(1);
  });

  it('points at capitals when a keyword is written in lowercase', async () => {
    const lesson: LearnLesson = { ...celsius, tests: undefined, expectedOutput: '1', mustContain: ['FOR'] };
    const result = await checkLessonCode(lesson, 'for i <- 1 to 1\n  output i\nnext i', { strict: true });
    expect(result.message).toContain('you wrote `for`');
  });
});

describe('checkLessonCode extra-output explanations', () => {
  const lesson = (expectedOutput: string, inputs: string[] = []): LearnLesson => ({
    id: 't.extra',
    slug: 'extra',
    title: 'Extra',
    type: 'grade',
    minutes: 1,
    why: 'test',
    body: 'test',
    playable: true,
    solutionCode: '',
    tests: [{ inputs, expectedOutput }],
  });

  it('says to print only the number when a label surrounds it', async () => {
    const result = await checkLessonCode(lesson('32'), 'OUTPUT "It is ", 32, " F"');
    expect(result.reason).toBe('wrong_output');
    expect(result.message).toContain('only the answer `32`');
  });

  it('explains missing spaces from comma OUTPUT', async () => {
    const result = await checkLessonCode(lesson('Ada is 36'), 'OUTPUT "Ada", "is", 36', { strict: true });
    expect(result.message).toContain('wrong spacing');
  });

  it('explains extra lines from an OUTPUT inside a loop', async () => {
    const result = await checkLessonCode(lesson('80'), 'OUTPUT 80\nOUTPUT "Not Found"');
    expect(result.message).toContain('extra line');
  });
});

describe('mustContain ignores comments', () => {
  const divLesson: LearnLesson = {
    ...fileLesson,
    id: 't.div',
    slug: 'div',
    mustContain: ['DIV'],
    tests: [{ inputs: [], expectedOutput: '3' }],
  };

  it('does not count a needle that only appears in a comment', async () => {
    const result = await checkLessonCode(divLesson, '// x <- 7 DIV 2\nOUTPUT 7 / 2');
    expect(result.reason).toBe('must_contain');
    expect(result.message).toBe('Your code must include `DIV`.');
    expect(result.message).not.toContain('you wrote `DIV`');
  });

  it('still finds the needle in code, and keeps // inside a string', async () => {
    const result = await checkLessonCode(divLesson, 'OUTPUT 7 DIV 2 // DIV');
    expect(result.ok).toBe(true);
  });
});

describe('lenient checks (the default)', () => {
  const out = (expectedOutput: string, extra: Partial<LearnLesson> = {}): LearnLesson => ({
    ...celsius,
    tests: undefined,
    expectedOutput,
    ...extra,
  });

  it('lets capitals and spaces off, and says what the paper wants', async () => {
    const result = await checkLessonCode(out('Ready\nAda is 36'), 'OUTPUT "ready"\nOUTPUT "Ada", "is", 36');
    expect(result).toMatchObject({ ok: true, lenient: true });
    expect(result.message).toContain('In the exam, copy the output exactly');
    expect(result.message).toContain('`Ready / Ada is 36`');
  });

  it('says nothing extra when the answer is exact', async () => {
    const result = await checkLessonCode(out('Ready'), 'OUTPUT "Ready"');
    expect(result.lenient).toBeUndefined();
    expect(result.message).toBe('Output matches.');
  });

  it('fails the same answers when strict', async () => {
    const strict = { strict: true };
    expect((await checkLessonCode(out('Ready'), 'OUTPUT "ready"', strict)).ok).toBe(false);
    expect((await checkLessonCode(out('Ada is 36'), 'OUTPUT "Ada", "is", 36', strict)).ok).toBe(false);
  });

  it('still wants the right words, lines and numbers', async () => {
    expect((await checkLessonCode(out('Ready\nSet'), 'OUTPUT "Ready Set"')).ok).toBe(false);
    expect((await checkLessonCode(out('Ready\nSet'), 'OUTPUT "set"\nOUTPUT "ready"')).ok).toBe(false);
    expect((await checkLessonCode(out('1 2'), 'OUTPUT 12')).ok).toBe(false);
    expect((await checkLessonCode(out('Go!'), 'OUTPUT "Go"')).ok).toBe(false);
  });

  it('does not mention capitals when only the order is wrong', async () => {
    const result = await checkLessonCode(out('Ready\nSet'), 'OUTPUT "set"\nOUTPUT "ready"');
    expect(result.message).toContain('Wrong order');
    expect(result.message).not.toContain('capitals');
  });

  it('stays exact in a lesson about exact output', async () => {
    const result = await checkLessonCode(out('Score: 42', { exactOutput: true }), 'OUTPUT "Score:", 42');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('wrong spacing');
  });

  it('keeps comparing capitals in a lesson about capitals', async () => {
    const lesson = out('HELLO', { solutionCode: 'OUTPUT UCASE("hello")' });
    expect((await checkLessonCode(lesson, 'OUTPUT "hello"')).ok).toBe(false);
  });

  it('finds required code in any capitals and spacing', async () => {
    const loop = out('1', { mustContain: ['FOR', 'NEXT'] });
    const pass = await checkLessonCode(loop, 'for i <- 1 to 1\n  output i\nnext i');
    expect(pass.ok).toBe(true);
    expect(pass.message).toContain('write `FOR` in capitals');
    const count = out('1', { mustContain: ['Count <- Count + 1'] });
    expect((await checkLessonCode(count, 'Count <- 0\nCount←Count+1\nOUTPUT Count')).ok).toBe(true);
  });

  it('does not find a keyword inside another word, a string or a comment', async () => {
    const lesson = out('1', { mustContain: ['TO'] });
    for (const code of ['Total <- 1\nOUTPUT Total', 'X <- "to"\nOUTPUT 1', 'OUTPUT 1 // to']) {
      expect((await checkLessonCode(lesson, code)).reason).toBe('must_contain');
    }
  });
});

describe('looksLikeOwnProgram', () => {
  const lesson: LearnLesson = { ...celsius, tests: undefined, expectedOutput: 'Hi', solutionCode: 'OUTPUT "Hi"' };

  it('spots INPUT in a lesson that has none, and a much longer program', () => {
    expect(looksLikeOwnProgram(lesson, 'INPUT Name\nOUTPUT Name')).toBe(true);
    expect(looksLikeOwnProgram(lesson, 'OUTPUT 1\n'.repeat(12))).toBe(true);
  });

  it('leaves an attempt at the lesson alone', () => {
    expect(looksLikeOwnProgram(lesson, 'OUTPUT "Hello"\n// INPUT comes later')).toBe(false);
    expect(looksLikeOwnProgram(celsius, 'INPUT C\nOUTPUT C')).toBe(false);
  });
});
