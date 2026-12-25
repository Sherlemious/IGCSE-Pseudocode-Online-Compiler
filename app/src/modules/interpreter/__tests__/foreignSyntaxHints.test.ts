import { describe, expect, it } from 'vitest';
import { categorizeParseError, humanizeParseError, parseHintDetail, resolveOffendingLine } from '../errorMessages';
import { parse } from '../parser';
import { applyQuickFix, findQuickFix } from '../quickFix';

/** The first error of a program, the way the Run button explains it, plus the program after "Fix it". */
function firstHint(code: string) {
  const { errors } = parse(code);
  expect(errors.length).toBeGreaterThan(0);
  const lines = code.split('\n');
  const { line, text } = resolveOffendingLine(lines, errors[0].line);
  const ctx = { lines, line };
  const fix = findQuickFix(code, line);
  return {
    category: categorizeParseError(errors[0].message, text, ctx),
    message: humanizeParseError(errors[0].message, text, ctx),
    detail: parseHintDetail(text, ctx),
    fixed: fix ? applyQuickFix(code, fix) : null,
  };
}

describe('READ and WRITE from other languages', () => {
  it.each([
    ['READ Price', 'INPUT Price'],
    ['read(Price)', 'INPUT Price'],
    ['GET Marks[i]', 'INPUT Marks[i]'],
    ['READ Name, Age', 'INPUT Name\nINPUT Age'],
  ])('%s', (code, fixed) => {
    const h = firstHint(code);
    expect(h.category).toBe('wrong_language_keyword');
    expect(h.message).toContain('Use INPUT instead');
    expect(h.message).not.toContain('REAL');
    expect(h.fixed).toBe(fixed);
  });

  it('WRITE is OUTPUT, not a typo of WHILE', () => {
    const h = firstHint('WRITE("Total", Sum)');
    expect(h.message).toContain('Use OUTPUT instead');
    expect(h.message).not.toContain('WHILE');
    expect(h.fixed).toBe('OUTPUT "Total", Sum');
  });

  it('leaves a sentence alone, and says READ is taken when it is used as a name', () => {
    expect(firstHint('Get the number').category).toBe('plain_english');
    expect(firstHint('Read <- 5').message).toContain('is a pseudocode keyword');
  });
});

describe('== in a condition', () => {
  it('says to compare with one =, never to use <-', () => {
    const h = firstHint('INPUT Name\nWHILE Name == "" DO\n  INPUT Name\nENDWHILE');
    expect(h.category).toBe('equality_operator_double');
    expect(h.message).toContain('WHILE Name = "" DO');
    expect(h.message).not.toContain('<-');
    expect(h.fixed).toContain('WHILE Name = "" DO');
  });

  it('ignores == inside text', () => {
    expect(firstHint('OUTPUT "a == b" Total').category).not.toBe('equality_operator_double');
  });
});

describe('++ and += ', () => {
  it.each([
    ['i++', 'i <- i + 1'],
    ['i--', 'i <- i - 1'],
    ['Total += Price * 2', 'Total <- Total + (Price * 2)'],
    ['Marks[i] -= 5', 'Marks[i] <- Marks[i] - 5'],
  ])('%s', (code, fixed) => {
    const h = firstHint(code);
    expect(h.category).toBe('step_operator');
    expect(h.fixed).toBe(fixed);
  });
});

describe('a FOR loop without a proper FOR', () => {
  it('names the missing word', () => {
    const h = firstHint('i <- 1 TO 5\n  OUTPUT i\nNEXT i');
    expect(h.category).toBe('for_missing');
    expect(h.detail).toBe('no_for');
    expect(h.fixed).toBe('FOR i <- 1 TO 5\n  OUTPUT i\nNEXT i');
  });

  it('spots a missing space after FOR', () => {
    const h = firstHint('forcount<-1to 3\n  OUTPUT count\nNEXT count');
    expect(h.detail).toBe('no_space');
    expect(h.fixed).toBe('FOR count <- 1 TO 3\n  OUTPUT count\nNEXT count');
  });

  it('offers no fix when there is no NEXT to close it', () => {
    expect(firstHint('Score = 1 TO 30\nOUTPUT Score').fixed).toBeNull();
  });
});

describe('a keyword in the wrong place', () => {
  it('never suggests the word the student already typed', () => {
    const type = firstHint('OUTPUT real');
    expect(type.message).toContain('REAL is a data type');
    expect(type.message).not.toContain('did you mean');
    expect(firstHint('IF x MOD 2 = then\n  OUTPUT x\nENDIF').message).toContain('missing before THEN');
    expect(firstHint('x <- 1\nor').message).toContain('on both sides');
  });
});
