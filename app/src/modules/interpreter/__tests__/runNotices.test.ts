import { describe, expect, it } from 'vitest';
import { findChainedComparison } from '../chainedComparison';
import { categorizeParseError, humanizeParseError, parseHintDetail } from '../errorMessages';
import { neverCalledNotice, noOutputNotice, runNotices } from '../runNotices';
import { parse } from '../parser';
import { gradeSubmission } from '@/modules/practice/autograder';

const hintFor = async (code: string, inputs: string[] = []) => (await gradeSubmission(code, inputs, 'unused')).error;

describe('hints for shapes students stayed stuck on', () => {
  it('FOR with no start value', async () => {
    for (const header of ['FOR j <- TO 3', 'FOR j = TO 3', 'FOR j ← TO 3']) {
      const e = await hintFor(`${header}\n  OUTPUT j\nNEXT j`);
      expect(e?.category).toBe('for_start_missing');
      expect(e?.hint).toContain('FOR j <- 1 TO 3');
    }
    expect((await hintFor('FOR i <- TO 19 STEP 2\n  OUTPUT i\nNEXT i'))?.hint).toContain('FOR i <- 1 TO 19 STEP 2');
    expect((await hintFor('FOR j : 1 TO 3\n  OUTPUT j\nNEXT j'))?.category).toBe('for_loop_assignment');
  });

  it('a routine named after a keyword', async () => {
    const e = await hintFor('PROCEDURE Div(N1 : REAL, N2 : REAL)\n  OUTPUT N1 / N2\nENDPROCEDURE\nCALL Div(1, 2)');
    expect(e?.category).toBe('reserved_routine_name');
    expect(e?.hint).toContain('whole-number division');
    expect(e?.hint).toContain('`Divide`');
    expect(parseHintDetail('FUNCTION Mod(A : INTEGER) RETURNS INTEGER')).toBe('mod');
    // Soft keywords and ordinary names are fine.
    expect(parseHintDetail('PROCEDURE Divide(A : INTEGER)')).toBeNull();
    expect(categorizeParseError('no viable alternative', 'CALL PROCEDURE(8)')).not.toBe('reserved_routine_name');
    expect(parseHintDetail('PROCEDURE New(A : INTEGER)')).toBeNull();
  });

  it('ELSE straight inside a WHILE', async () => {
    const e = await hintFor(
      'INPUT Number\nWHILE Number > 3 AND Number < 20 DO\n  OUTPUT "a"\nELSE\n  OUTPUT "b"\n  INPUT Number\nENDIF',
      ['5'],
    );
    expect(e?.category).toBe('stray_else');
    expect(e?.hint).toContain('inside the WHILE loop from line 2');
    expect(e?.hint).toContain('IF Number > 3 AND Number < 20 THEN');
  });

  it('keeps the closed-IF explanation when the IF was inside the loop', () => {
    const lines = 'WHILE A > 1 DO\nIF A = 2 THEN\nOUTPUT 1\nENDIF\nELSE'.split('\n');
    expect(parseHintDetail('ELSE', { lines, line: 5 })).toBe('already_closed');
    const after = 'IF A = 2 THEN\nOUTPUT 1\nENDIF\nWHILE A > 1 DO\nOUTPUT 2\nELSE'.split('\n');
    expect(parseHintDetail('ELSE', { lines: after, line: 6 })).toBe('loop_else');
  });

  it('a condition on its own line, naming the chained comparison above it', async () => {
    const e = await hintFor('INPUT Mark\nIF 90<=Mark>=100\n  OUTPUT "A"\nMark<40\n  OUTPUT "U"\nENDIF', ['5']);
    expect(e?.category).toBe('bare_condition');
    expect(e?.hint).toContain('IF Mark<40 THEN');
    expect(e?.hint).toContain('Line 2 also needs changing: IF Mark >= 90 AND Mark <= 100 THEN');
  });

  it('leaves an assignment and a call alone', () => {
    const raw = "no viable alternative at input '\\nMark'";
    expect(categorizeParseError(raw, 'Mark <- 40 +')).not.toBe('bare_condition');
    expect(categorizeParseError(raw, 'Otherwise >= "A"')).not.toBe('bare_condition');
    expect(humanizeParseError(raw, 'Mark <-40')).not.toContain('only a condition');
  });
});

describe('findChainedComparison', () => {
  it.each([
    ['IF 90<=Mark>=100', 'IF Mark >= 90 AND Mark <= 100 THEN'],
    ['ELSEIF 80 <= Mark >= 90 THEN', 'ELSEIF Mark >= 80 AND Mark <= 90 THEN'],
    ['WHILE 1 < Mark < 100 DO', 'WHILE Mark > 1 AND Mark < 100 DO'],
    ['IF Mark >= 90 <= 100 THEN // top', 'IF Mark >= 90 AND Mark <= 100 THEN'],
    ['IF 0 <= Marks[i] <= 10 AND Ok THEN', 'IF Marks[i] >= 0 AND Marks[i] <= 10 AND Ok THEN'],
    ['UNTIL Low <= N <= High', 'UNTIL N >= Low AND N <= High'],
  ])('%s', (line, corrected) => {
    const hit = findChainedComparison(line);
    expect(hit?.correctedLine).toBe(corrected);
  });

  it.each([
    'IF Mark >= 90 AND Mark <= 100 THEN',
    'IF (A > B) = (C > D) THEN',
    'IF A > B = TRUE THEN',
    'OUTPUT "1 < x < 3"',
    'IF Name = "1 < x < 3" THEN',
    'IF A <> B THEN',
    'IF ELSE 59 < Marks >= 40',
  ])('ignores %s', (line) => expect(findChainedComparison(line)).toBeNull());
});

describe('a run that printed nothing', () => {
  it('suggests an OUTPUT with the last variable used', () => {
    const n = runNotices('INPUT Price\nTotal <- Price * 2', false);
    expect(n.map((x) => x.id)).toEqual(['no_output']);
    expect(n[0].text).toContain('OUTPUT Total');
    expect(noOutputNotice('INPUT Name, "Your name?"').text).toContain('OUTPUT Name');
    expect(noOutputNotice('DECLARE X : INTEGER').text).toContain('OUTPUT "Hello"');
  });

  it('points at the condition when an OUTPUT line was never reached', () => {
    expect(noOutputNotice('X <- 1\nIF X > 5 THEN\n  OUTPUT X\nENDIF').text).toContain('never reached an OUTPUT line');
    expect(noOutputNotice('X <- 1 // OUTPUT X').text).toContain('no OUTPUT line');
  });

  it('knows about files and comment-only programs', () => {
    expect(noOutputNotice('OPENFILE "a.txt" FOR WRITE\nWRITEFILE "a.txt", X').text).toContain('wrote to a file');
    expect(noOutputNotice('// just a note').text).toContain('no code to run yet');
  });

  it('gives one explanation, and none when something was printed', () => {
    expect(runNotices('PROCEDURE Main()\n  OUTPUT 1\nENDPROCEDURE', false).map((n) => n.id)).toEqual(['never_called']);
    expect(runNotices('Total <- 1', true)).toEqual([]);
  });
});

describe('never-called routines', () => {
  it('names only the routine that starts the others', () => {
    const n = neverCalledNotice(
      'PROCEDURE Main()\n  CALL Greet("Sam")\nENDPROCEDURE\nPROCEDURE Greet(N : STRING)\n  OUTPUT N\nENDPROCEDURE',
    );
    expect(n?.text).toContain('You defined Main but never called it');
    expect(n?.text).toContain('Add CALL Main()');
    expect(n?.text).not.toContain('Greet');
  });

  it('writes a call that runs, with sample values', () => {
    const code = 'PROCEDURE Show(A, B : INTEGER, N : STRING)\n  OUTPUT A + B, N\nENDPROCEDURE';
    expect(neverCalledNotice(code)?.text).toContain('CALL Show(5, 5, "Sam")');
    const fn = 'FUNCTION Half(N : REAL) RETURNS REAL\n  RETURN N / 2\nENDFUNCTION';
    expect(neverCalledNotice(fn)?.text).toContain('OUTPUT Half(2.5)');
    expect(parse(`${fn}\nOUTPUT Half(2.5)`).errors).toHaveLength(0);
  });

  it('handles recursion, several routines and brackets left out', () => {
    expect(neverCalledNotice('PROCEDURE Loop\n  CALL Loop\nENDPROCEDURE')?.text).toContain('CALL Loop()');
    const two = 'PROCEDURE A()\nOUTPUT 1\nENDPROCEDURE\nPROCEDURE B()\nOUTPUT 2\nENDPROCEDURE';
    expect(neverCalledNotice(two)?.text).toContain('You defined A and B but never called them');
  });

  it('says nothing when it is called, or only named in a comment or string', () => {
    const def = 'PROCEDURE Main()\n  X <- 1\nENDPROCEDURE\n';
    expect(neverCalledNotice(`${def}CALL Main()`)).toBeNull();
    expect(neverCalledNotice(`${def}// CALL Main()\nY <- "Main"`)?.id).toBe('never_called');
    expect(neverCalledNotice('CLASS Pet\nPUBLIC PROCEDURE NEW()\nENDPROCEDURE\nENDCLASS')).toBeNull();
  });

  it('only speaks up when nothing was printed', () => {
    const code = 'PROCEDURE Main()\n  OUTPUT 1\nENDPROCEDURE\nOUTPUT 2';
    expect(runNotices(code, true)).toEqual([]);
    expect(runNotices('IF 1 < X < 3 THEN\nOUTPUT 1\nENDIF', true)[0].id).toBe('chained_comparison');
  });
});
