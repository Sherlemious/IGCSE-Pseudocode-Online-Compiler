'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, X } from 'lucide-react';
import Modal, { ConfirmDialog } from '@/shared/ui/Modal';
import { authHref } from '@/modules/auth/callback';
import { clockLabel, EXAM_MARKS, EXAM_MINUTES } from './examMode';

/** Its own component, so the tick redraws the clock and not the editor. */
export function ExamClock({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const { text, over } = clockLabel(startedAt, now);
  return (
    <span role="timer" className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2 text-xs tabular-nums ${over ? 'text-warning' : 'text-light-text'}`}>
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {text}
    </span>
  );
}

export function ExamModeDialogs({
  questionId,
  dialog,
  signedIn,
  hasWork,
  onStart,
  onLeave,
  onClose,
}: {
  questionId: string;
  dialog: 'start' | 'leave' | null;
  signedIn: boolean;
  /** There is an answer in the editor to keep. */
  hasWork: boolean;
  onStart: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const primary =
    'rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90';
  return (
    <>
      <Modal open={dialog === 'start'} onClose={onClose} title="Exam conditions">
        <ul className="mb-4 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-light-text">
          <li>
            {EXAM_MINUTES} minutes for {EXAM_MARKS} marks, the same pace as Paper 2. You can go over.
          </li>
          <li>An empty page. No Run, no Check, no hints and no solution until you finish.</li>
          <li>Then your answer is marked out of {EXAM_MARKS}, like an examiner would.</li>
        </ul>
        <p className="mb-4 text-xs leading-relaxed text-dark-text">
          This uses one marking. You get 3 free, then they come with the student pass or monthly plan.
          {hasWork && ' The code you have now is kept, and you can put it back afterwards.'}
        </p>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-xs text-dark-text transition-colors hover:bg-background hover:text-light-text"
          >
            Not now
          </button>
          {signedIn ? (
            <button type="button" autoFocus onClick={onStart} className={primary}>
              Start the {EXAM_MINUTES} minutes
            </button>
          ) : (
            <Link href={authHref('signup', `/practice/${questionId}?exam=1`)} className={primary}>
              Sign in to start
            </Link>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        open={dialog === 'leave'}
        onClose={onClose}
        onConfirm={onLeave}
        title="Leave without marking?"
        message={
          hasWork
            ? 'What you wrote in this attempt is deleted, and your earlier code comes back.'
            : 'What you wrote in this attempt is deleted.'
        }
        confirmLabel="Leave"
      />
    </>
  );
}

/** After an attempt, when there was other code in the editor before it. */
export function EarlierAnswerBar({ onRestore, onDrop }: { onRestore: () => void; onDrop: () => void }) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-3 py-1.5 text-xs text-dark-text">
      <span className="min-w-0 flex-1">This is your exam answer. The code you had before is kept.</span>
      <button type="button" onClick={onRestore} className="shrink-0 font-semibold text-primary hover:underline">
        Put it back
      </button>
      <button
        type="button"
        onClick={onDrop}
        aria-label="Delete the earlier code"
        title="Delete the earlier code"
        className="shrink-0 rounded p-0.5 hover:text-light-text"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
