'use client';

import { useEffect, useRef, useState } from 'react';
import Link from '@/shared/ui/HoverPrefetchLink';
import { ArrowLeft, ArrowRight, Braces, Loader2, Map as MapIcon } from 'lucide-react';
import { captureEvent } from '@/modules/interpreter/analytics';
import { COURSE_CHOICES } from './courseChoice';
import { writeExamChoice } from './examChoice';

export const LEARN_FIRST_SEEN_KEY = 'learn_first_start_seen';

type Props = {
  /** Called when they pick the compiler; the playground carries on as usual. */
  onUseCompiler: () => void;
  /** `start-card-choices` experiment, test arm: every choice on one screen. */
  oneScreen?: boolean;
};

const CHOICE_CLASS =
  'flex w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/10';
const ICON_CLASS = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary';

/**
 * `learn-first-start` experiment, test arm: what a first-time visitor on the
 * playground sees. It asks what they came to do first, and only someone who
 * wants lessons is asked which exam. The card used to open on the exam list, so
 * people with a program to write picked an exam and landed in lesson 1.
 *
 * With `oneScreen` there is no second step: each exam is listed next to the
 * compiler, labelled as lessons so it can't be mistaken for the editor.
 */
export default function LearnFirstStart({ onUseCompiler, oneScreen = false }: Props) {
  const sent = useRef(false);
  const [step, setStep] = useState<'start' | 'exam'>('start');
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The Learn page takes a couple of seconds to arrive on a phone, and with no sign
  // of progress people tapped the card again and again (3 taps in 2 s was recorded).
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    if (!opening) return;
    // If the navigation never happens, give the card back instead of leaving it stuck.
    const reset = setTimeout(() => setOpening(null), 8000);
    return () => clearTimeout(reset);
  }, [opening]);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    try {
      localStorage.setItem(LEARN_FIRST_SEEN_KEY, '1');
    } catch {
      /* the card may show again next visit; harmless */
    }
    captureEvent('learn_first_start_shown', { steps: oneScreen ? 1 : 2 });
  }, [oneScreen]);

  // The button just pressed is gone after a step change, so move focus with it.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const chooseCompiler = () => {
    captureEvent('learn_first_start_clicked', { choice: 'compiler' });
    onUseCompiler();
  };

  const goTo = (next: 'start' | 'exam') => {
    captureEvent('learn_first_start_step', { step: next });
    setStep(next);
  };

  const examLinks = COURSE_CHOICES.map((choice) => (
    <Link
      key={choice.id}
      href={`${choice.startHref}?from=first_visit`}
      onClick={(e) => {
        if (opening) {
          e.preventDefault();
          return;
        }
        setOpening(choice.id);
        writeExamChoice(choice.id);
        captureEvent('learn_first_start_clicked', {
          choice: 'learn',
          destination: 'lesson_1',
          course: choice.id,
        });
      }}
      aria-busy={opening === choice.id}
      className={`${CHOICE_CLASS} ${opening ? 'opacity-80' : ''}`}
    >
      <span className={ICON_CLASS}>
        <MapIcon size={17} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-light-text">
          {opening === choice.id ? 'Opening…' : oneScreen ? choice.lessonsLabel : `${choice.exam} ${choice.paper}`}
        </span>
        <span className="block text-xs text-dark-text">{oneScreen ? choice.lessonsBlurb : choice.audience}</span>
      </span>
      {opening === choice.id ? (
        <Loader2 size={16} className="shrink-0 animate-spin text-primary" aria-hidden="true" />
      ) : (
        <ArrowRight size={16} className="shrink-0 text-primary" aria-hidden="true" />
      )}
    </Link>
  ));

  const compilerButton = (
    <button type="button" onClick={chooseCompiler} className={CHOICE_CLASS}>
      <span className={ICON_CLASS}>
        <Braces size={17} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-light-text">Write my own code</span>
        <span className="block text-xs text-dark-text">Open the compiler and run any pseudocode</span>
      </span>
      <ArrowRight size={16} className="shrink-0 text-primary" aria-hidden="true" />
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 px-4 backdrop-blur-sm animate-fade-in-up"
      role="dialog"
      aria-modal="true"
      aria-labelledby="learn-first-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface shadow-intense">
        <div className="h-0.5 bg-gradient-to-r from-primary via-primary/60 to-transparent" />
        <div className="p-5 sm:p-6">
          <h2
            id="learn-first-title"
            ref={headingRef}
            tabIndex={-1}
            style={{ outline: 'none' }}
            className="text-base font-semibold text-light-text"
          >
            {step === 'start' ? 'What do you want to do?' : 'Which exam are you taking?'}
          </h2>

          {oneScreen ? (
            <>
              <div className="mt-4 space-y-2">
                {examLinks}
                {compilerButton}
              </div>
              <p className="mt-3 text-xs text-dark-text">The first three levels of lessons are free.</p>
            </>
          ) : step === 'start' ? (
            <div className="mt-4 space-y-2">
              {compilerButton}
              <button type="button" onClick={() => goTo('exam')} className={CHOICE_CLASS}>
                <span className={ICON_CLASS}>
                  <MapIcon size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-light-text">Learn step by step</span>
                  <span className="block text-xs text-dark-text">
                    Short lessons, each one checked for you. The first three levels are free
                  </span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-primary" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <p className="mt-1.5 text-sm leading-relaxed text-dark-text">
                O Level starts by printing one line. A Level starts at records.
              </p>
              <div className="mt-4 space-y-2">{examLinks}</div>
              <button
                type="button"
                onClick={() => goTo('start')}
                className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs text-dark-text hover:text-light-text"
              >
                <ArrowLeft size={13} aria-hidden="true" />
                Back
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
