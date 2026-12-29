import { localDay, type LoggedMistake, type MistakeLog } from '@/modules/interpreter/mistakeLog';

/** What the student did with the exercises for one mistake. */
export interface ReviewState {
  /** Right answers in a row, since the mistake was last made. */
  right: number;
  /** Exercises shown so far, so the next one is a different one. */
  round: number;
  /** Not before this local day. */
  due: string;
  /** Local day of the last answer or dismissal. */
  on: string;
}

export type Reviews = Record<string, ReviewState>;

/** A single slip is not a habit. */
const MIN_COUNT = 2;
/** Days until the same mistake is asked about again, after each right answer. */
const GAPS = [3, 10];

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, d + n));
}

const lastDay = (m: LoggedMistake) => m.days[m.days.length - 1];

function isDue(mistake: LoggedMistake, review: ReviewState | undefined, today: string): boolean {
  // Made today: the hint in the editor is already dealing with it.
  if (mistake.count < MIN_COUNT || lastDay(mistake) >= today) return false;
  if (!review) return true;
  // Made again since we last asked: whatever was learnt didn't stick.
  if (lastDay(mistake) > review.on) return true;
  return review.right <= GAPS.length && review.due <= today;
}

/** The mistake to bring back today: the one made on most days, then most often. */
export function pickReview(
  log: MistakeLog,
  reviews: Reviews,
  reviewable: ReadonlySet<string>,
  today: string,
): string | null {
  const due = Object.entries(log)
    .filter(([hintId, m]) => reviewable.has(hintId) && isDue(m, reviews[hintId], today))
    .sort(([, a], [, b]) => b.days.length - a.days.length || b.count - a.count);
  return due[0]?.[0] ?? null;
}

/** `right`: solved. `later`: closed without solving, so it comes back another day. */
export function afterReview(
  review: ReviewState | undefined,
  mistake: LoggedMistake,
  outcome: 'right' | 'later',
  today: string,
): ReviewState {
  const relapsed = !!review && lastDay(mistake) > review.on;
  const streak = review && !relapsed ? review.right : 0;
  const right = outcome === 'right' ? streak + 1 : streak;
  const gap = outcome === 'right' ? (GAPS[right - 1] ?? GAPS[GAPS.length - 1]) : GAPS[0];
  return { right, round: (review?.round ?? 0) + 1, due: addDays(today, gap), on: today };
}

export function parseReviews(raw: string | null): Reviews {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as Record<string, Partial<ReviewState> | null> | null;
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(
      Object.entries(value).flatMap(([hintId, r]) =>
        r && typeof r.right === 'number' && typeof r.round === 'number' && typeof r.due === 'string' && typeof r.on === 'string'
          ? [[hintId, { right: r.right, round: r.round, due: r.due, on: r.on }]]
          : [],
      ),
    );
  } catch {
    return {};
  }
}
