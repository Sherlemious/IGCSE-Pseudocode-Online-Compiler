/**
 * Which mistakes this browser keeps making in the playground, and on which days.
 * Local only: hint ids and dates, never code. The practice module turns it into
 * a short exercise on a later day.
 */

const KEY = 'playground_mistake_log';
/** Days kept per mistake: enough to see that it keeps coming back. */
const MAX_DAYS = 10;

export interface LoggedMistake {
  count: number;
  /** Local days (YYYY-MM-DD) it happened on, oldest first. */
  days: string[];
}

export type MistakeLog = Record<string, LoggedMistake>;

export function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addMistake(log: MistakeLog, hintId: string, day: string): MistakeLog {
  const seen = log[hintId] ?? { count: 0, days: [] };
  return {
    ...log,
    [hintId]: {
      count: seen.count + 1,
      days: seen.days.includes(day) ? seen.days : [...seen.days, day].slice(-MAX_DAYS),
    },
  };
}

export function parseMistakeLog(raw: string | null): MistakeLog {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as Record<string, Partial<LoggedMistake> | null> | null;
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(
      Object.entries(value).flatMap(([hintId, m]) =>
        m && typeof m.count === 'number' && Array.isArray(m.days) && m.days.length > 0
          ? [[hintId, { count: m.count, days: m.days.filter((d) => typeof d === 'string') }]]
          : [],
      ),
    );
  } catch {
    return {};
  }
}

export function readMistakeLog(): MistakeLog {
  try {
    return parseMistakeLog(localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

export function logMistake(hintId: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(addMistake(readMistakeLog(), hintId, localDay(new Date()))));
  } catch {
    /* storage blocked: nothing to review later */
  }
}
