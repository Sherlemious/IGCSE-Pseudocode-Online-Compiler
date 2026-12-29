'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, ClipboardCheck, Loader2, Target, X } from 'lucide-react';
import { captureEvent } from '@/modules/interpreter/analytics';
import { diagnoseOutput } from '../outputDiagnosis';
import type { EditorQuestion, PickedBy } from './questions';
import type { EditorQuestionResult } from './useEditorQuestion';

const LEAD: Record<PickedBy, string> = {
  mistake: 'You just fixed a mistake like this. Try one more:',
  program: 'Try a short question that uses the same idea:',
  default: 'Try a short question:',
};

/** Under the output of a finished run. */
export function EditorQuestionOffer({
  question,
  pickedBy,
  started,
  onStart,
  onDismiss,
}: {
  question: EditorQuestion;
  pickedBy: PickedBy;
  started: boolean;
  onStart: () => void;
  onDismiss: () => void;
}) {
  return (
    <section
      aria-label="Practice question"
      className="relative mt-3 max-w-xl rounded-lg border border-primary/30 bg-primary/5 p-3 pr-9 font-sans text-xs tracking-normal"
    >
      <p className="text-dark-text">{started ? 'Your question is still open:' : LEAD[pickedBy]}</p>
      <p className="mt-1 text-sm font-medium leading-snug text-light-text">{question.ask}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <button
          type="button"
          onClick={onStart}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-semibold text-on-primary transition-colors hover:bg-primary/90"
        >
          <Target className="h-3.5 w-3.5" aria-hidden="true" />
          {started ? 'Go back to it' : 'Try it here'}
        </button>
        <span className="text-dark-text">Opens in a new tab in the editor. Your program stays as it is.</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Hide this question"
        className="absolute right-2 top-2 rounded p-1 text-dark-text transition-colors hover:text-light-text"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </section>
  );
}

function Sample({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-dark-text">{label}</div>
      <pre className="mt-0.5 max-h-24 overflow-auto rounded border border-border bg-background px-2 py-1 font-mono text-xs text-light-text">
        {text || ' '}
      </pre>
    </div>
  );
}

function Feedback({ question, result }: { question: EditorQuestion; result: EditorQuestionResult }) {
  // A test they can see explains itself; a hidden one can only say that it failed.
  const failed = result.results.find((r) => !r.passed && !r.hidden) ?? result.results.find((r) => !r.passed);
  if (!failed) return null;

  if (failed.error) {
    const line = failed.error.line ? `Line ${failed.error.line}: ` : '';
    return (
      <p className="text-light-text">
        {line}
        {failed.error.hint ?? failed.error.message}
      </p>
    );
  }
  if (failed.hidden) {
    return (
      <p className="text-light-text">
        The tests you can see pass, but one with other numbers does not. Try 0, a negative number or a large one.
      </p>
    );
  }
  const expected = failed.expectedOutput ?? '';
  const actual = failed.actualOutput ?? '';
  return (
    <div className="space-y-2">
      <p className="text-light-text">{diagnoseOutput(expected, actual).sentence}</p>
      <div className="grid grid-cols-3 gap-2">
        <Sample label="Input" text={(failed.inputs ?? []).join('\n')} />
        <Sample label="Expected" text={expected} />
        <Sample label="You printed" text={actual} />
      </div>
      <p className="text-dark-text">{question.hint}</p>
    </div>
  );
}

/** Docked under the output while the question's tab is open. */
export function EditorQuestionPanel({
  question,
  solved,
  checking,
  result,
  checkError,
  canCheck,
  onCheck,
  onClose,
}: {
  question: EditorQuestion;
  solved: boolean;
  checking: boolean;
  result: EditorQuestionResult | null;
  checkError: string | null;
  canCheck: boolean;
  onCheck: () => void;
  onClose: () => void;
}) {
  const passedNow = !!result && result.passCount === result.totalCount;
  return (
    <section
      aria-label={`Question: ${question.title}`}
      className="flex max-h-[60%] shrink-0 flex-col border-t border-border bg-surface font-sans text-xs"
    >
      <div className="flex shrink-0 items-start gap-3 px-3 pt-3">
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-light-text">{question.ask}</p>
        <button
          type="button"
          onClick={onCheck}
          disabled={checking || !canCheck}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {checking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {checking ? 'Checking' : 'Check'}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close this question"
          className="shrink-0 rounded p-1.5 text-dark-text transition-colors hover:text-light-text"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 overflow-y-auto px-3 pb-3 pt-2" aria-live="polite">
        {checkError ? (
          <p className="text-error">{checkError}</p>
        ) : passedNow || (solved && !result) ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="inline-flex items-center gap-1.5 font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Correct. All {result?.totalCount} tests passed.
            </p>
            <Link
              href="/practice?from=editor_question"
              onClick={() => captureEvent('editor_question_next_clicked', { question_title: question.title })}
              className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 font-semibold text-primary transition-colors hover:bg-primary/20"
            >
              Next question
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        ) : result ? (
          <div className="space-y-2">
            <p className="font-semibold text-warning">
              {result.passCount} of {result.totalCount} tests passed
            </p>
            <Feedback question={question} result={result} />
          </div>
        ) : (
          <div className="grid max-w-sm grid-cols-2 gap-2">
            <Sample label="Example input" text={question.exampleInput} />
            <Sample label="Output" text={question.exampleOutput} />
          </div>
        )}
      </div>
    </section>
  );
}
