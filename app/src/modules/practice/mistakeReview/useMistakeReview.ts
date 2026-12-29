'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePostHog } from 'posthog-js/react';
import { captureEvent } from '@/modules/interpreter/analytics';
import { localDay, readMistakeLog, type LoggedMistake } from '@/modules/interpreter/mistakeLog';
import { MISTAKE_REVIEW_FLAG } from '@/modules/telemetry/experiments';
import type { GradeResult } from '../autograder';
import type { ProgramTest } from '../lineProgram';
import { exerciseFor, REVIEWABLE_HINTS, type FixLineExercise } from './exercises';
import { afterReview, parseReviews, pickReview, type Reviews } from './schedule';

const REVIEWS_KEY = 'mistake_reviews';
const ARM_KEY = 'mistake_review_arm';

export interface MistakeReview {
  hintId: string;
  exercise: FixLineExercise;
  mistake: LoggedMistake;
}

export type ReviewFailure = GradeResult & { test: ProgramTest };

function readReviews(): Reviews {
  try {
    return parseReviews(localStorage.getItem(REVIEWS_KEY));
  } catch {
    return {};
  }
}

function forced(): 'test' | 'control' | null {
  const value = new URLSearchParams(window.location.search).get('mistake_review');
  return value === '1' ? 'test' : value === '0' ? 'control' : null;
}

/** The mistake due today. The forced version falls back to a sample, so it can always be seen. */
function findReview(isForced: boolean): MistakeReview | null {
  const log = readMistakeLog();
  const reviews = readReviews();
  const hintId = pickReview(log, reviews, REVIEWABLE_HINTS, localDay(new Date())) ?? (isForced ? 'missing_endif' : null);
  if (!hintId) return null;
  const exercise = exerciseFor(hintId, reviews[hintId]?.round ?? 0);
  return exercise && { hintId, exercise, mistake: log[hintId] ?? { count: 2, days: [localDay(new Date())] } };
}

/**
 * One short exercise for the mistake a student keeps making, on a later day than
 * they made it (flag `mistake-review`; a missing flag shows nothing). Decided once
 * per page load. The flag is read only when a review is due, so only those people
 * count as exposed.
 */
export function useMistakeReview(enabled: boolean) {
  const ph = usePostHog();
  const [review, setReview] = useState<MistakeReview | null>(null);
  const [text, setText] = useState('');
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<ReviewFailure | null>(null);
  const [solved, setSolved] = useState(false);
  const attempts = useRef(0);
  const decided = useRef(false);

  useEffect(() => {
    if (!enabled || decided.current) return;
    const arm = forced();
    const due = arm === 'control' ? null : findReview(arm === 'test');
    if (!due) {
      decided.current = true;
      return;
    }
    const show = () => {
      setReview(due);
      setText(due.exercise.lines[due.exercise.at - 1]);
      captureEvent('mistake_review_shown', {
        hint_id: due.hintId,
        exercise: due.exercise.id,
        days: due.mistake.days.length,
        count: due.mistake.count,
      });
    };
    const decide = () => {
      if (decided.current) return;
      let value: unknown = arm;
      try {
        value ??= localStorage.getItem(ARM_KEY) ?? ph?.getFeatureFlag(MISTAKE_REVIEW_FLAG);
        // Not loaded yet, or no such flag.
        if (value !== 'test' && value !== 'control') return;
        if (!arm) localStorage.setItem(ARM_KEY, value);
      } catch {
        if (value !== 'test') return;
      }
      decided.current = true;
      if (value === 'test') show();
    };
    decide();
    return ph?.onFeatureFlags(decide);
  }, [enabled, ph]);

  const save = useCallback((outcome: 'right' | 'later') => {
    if (!review || forced()) return;
    try {
      const reviews = readReviews();
      const next = afterReview(reviews[review.hintId], review.mistake, outcome, localDay(new Date()));
      localStorage.setItem(REVIEWS_KEY, JSON.stringify({ ...reviews, [review.hintId]: next }));
    } catch {
      /* storage blocked: it may be asked again */
    }
  }, [review]);

  const check = useCallback(async () => {
    if (!review || checking || solved) return;
    setChecking(true);
    // Loaded here: the checker is only needed by the few who get an exercise.
    const { firstFailure, withLine } = await import('../lineProgram');
    const { exercise, hintId } = review;
    const failed = await firstFailure(withLine(exercise.lines, exercise.at, text), exercise.tests);
    attempts.current += 1;
    captureEvent('mistake_review_checked', {
      hint_id: hintId,
      exercise: exercise.id,
      ok: !failed,
      attempt: attempts.current,
      error_category: failed?.error?.category ?? null,
    });
    setFailure(failed);
    setChecking(false);
    if (!failed) {
      setSolved(true);
      save('right');
    }
  }, [review, checking, solved, text, save]);

  const close = useCallback(() => {
    if (review && !solved) {
      captureEvent('mistake_review_dismissed', { hint_id: review.hintId, exercise: review.exercise.id, attempts: attempts.current });
      save('later');
    }
    setReview(null);
  }, [review, solved, save]);

  const edit = useCallback((value: string) => {
    setText(value);
    setFailure(null);
  }, []);

  return { review, text, edit, checking, failure, solved, check, close };
}
