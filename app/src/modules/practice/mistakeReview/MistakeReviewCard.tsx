'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { diagnoseOutput } from '../outputDiagnosis';
import ProgramLines from '../ProgramLines';
import type { ReviewFailure, useMistakeReview } from './useMistakeReview';

function explain(failure: ReviewFailure): string {
  if (failure.error) {
    const line = failure.error.line ? `Line ${failure.error.line}: ` : '';
    // The first line is the rule; the rest is an example with other names.
    return line + (failure.error.hint ?? failure.error.message).split('\n')[0];
  }
  const given = failure.test.inputs.length > 0 ? `With ${failure.test.inputs.join(', ')} as input: ` : '';
  return given + diagnoseOutput(failure.test.output, failure.actualOutput).sentence;
}

/** In the empty terminal, before the first run of the day. */
export default function MistakeReviewCard({ state }: { state: ReturnType<typeof useMistakeReview> }) {
  const { review, text, edit, checking, failure, solved, check, close } = state;
  if (!review) return null;
  const { exercise, mistake } = review;
  const days = mistake.days.length;
  const lines = exercise.lines.map((line, i) => (i === exercise.at - 1 ? text : line));

  return (
    <section aria-label={`Fix this line: ${exercise.topic}`} className="relative w-full max-w-xl rounded-lg border border-border bg-surface p-4 text-sm">
      <h3 className="pr-8 font-semibold text-light-text">{exercise.topic}</h3>
      <p className="mt-0.5 pr-8 text-xs text-dark-text">
        {days > 1 ? `You had this error on ${days} different days.` : `You had this error ${mistake.count} times last time.`} Here is
        a short one to practise.
      </p>
      <button
        type="button"
        onClick={close}
        aria-label="Close this exercise"
        className="absolute right-2.5 top-2.5 rounded p-1 text-dark-text transition-colors hover:text-light-text"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>

      <p className="mb-2 mt-3 text-light-text">{exercise.ask}</p>
      <ProgramLines
        lines={lines}
        editing={exercise.at}
        onChange={(_line, value) => edit(value)}
        onSubmit={() => void check()}
        locked={solved}
        // The editor keeps the focus: this card appears on its own.
        autoFocus={false}
      />

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2" aria-live="polite">
        {solved ? (
          <>
            <p className="flex min-w-0 flex-1 basis-56 items-start gap-1.5 text-light-text">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>
                <span className="font-semibold text-success">Correct.</span> {exercise.rule}
              </span>
            </p>
            <Link
              href="/practice/find-errors?from=mistake_review"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Find the errors in a longer program
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void check()}
              disabled={checking}
              className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              Check
            </button>
            {failure && <p className="min-w-0 flex-1 basis-56 text-xs leading-relaxed text-warning">{explain(failure)}</p>}
          </>
        )}
      </div>
    </section>
  );
}
