import { ALEVEL_COURSE_ID, COURSE_ID } from './types';
import type { LearnCourse, LearnLesson } from './types';
import { findLevelForLesson, flattenLessons } from './path';

const storageKey = (courseId: string) => `learn_progress:${courseId}`;

export const MAX_LEARN_CODE_CHARS = 20_000;

export type LessonProgress = {
  completedAt: string;
  attempts: number;
  lastOk?: boolean;
  lastReason?: string;
  lastCode?: string;
  updatedAt?: string;
};

export type ProgressMap = Record<string, LessonProgress>;

/** Older editor builds wrote A Level attempts under the IGCSE storage key.
 * Save the destination first so a quota failure never loses the only copy. */
export function repairMisplacedAttempts(): void {
  try {
    const igcse = loadProgress(COURSE_ID);
    const misplaced = Object.keys(igcse).filter((id) => /^as\d+\.\d+$/.test(id));
    if (!misplaced.length) return;
    const key = storageKey(ALEVEL_COURSE_ID);
    const target: ProgressMap = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!target || typeof target !== 'object' || Array.isArray(target)) return;
    for (const id of misplaced) {
      const attempt = igcse[id];
      const existing = target[id];
      const merged = existing ? mergeLesson(existing, attempt) : attempt;
      merged.lastCode ??= attempt.lastCode ?? existing?.lastCode;
      target[id] = merged;
      delete igcse[id];
    }
    localStorage.setItem(key, JSON.stringify(target));
    localStorage.setItem(storageKey(COURSE_ID), JSON.stringify(igcse));
  } catch {
    /* Storage unavailable or full. Retry next visit. */
  }
}

export type LessonProgressPatch = {
  lastOk?: boolean;
  lastReason?: string;
  lastCode?: string;
};

export function loadProgress(courseId: string = COURSE_ID): ProgressMap {
  try {
    const raw = localStorage.getItem(storageKey(courseId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProgressMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgress(map: ProgressMap, courseId: string = COURSE_ID): void {
  try {
    localStorage.setItem(storageKey(courseId), JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('learn-progress-changed', { detail: { courseId } }));
  } catch {
    /* private mode / quota */
  }
}

function capCode(code: string | undefined): string | undefined {
  if (code === undefined) return undefined;
  return code.length > MAX_LEARN_CODE_CHARS ? code.slice(0, MAX_LEARN_CODE_CHARS) : code;
}

export function markAttempt(
  lessonId: string,
  extra: LessonProgressPatch,
  courseId: string,
): ProgressMap {
  const map = loadProgress(courseId);
  const prev = map[lessonId];
  const now = new Date().toISOString();
  map[lessonId] = {
    completedAt: prev?.completedAt ?? '',
    attempts: (prev?.attempts ?? 0) + 1,
    lastOk: extra.lastOk ?? false,
    lastReason: extra.lastReason ?? prev?.lastReason,
    lastCode: capCode(extra.lastCode !== undefined ? extra.lastCode : prev?.lastCode),
    updatedAt: now,
  };
  saveProgress(map, courseId);
  return map;
}

export function markComplete(lessonId: string, attempts?: number, courseId: string = COURSE_ID): ProgressMap {
  const map = loadProgress(courseId);
  const prev = map[lessonId];
  const now = new Date().toISOString();
  map[lessonId] = {
    completedAt: prev?.completedAt || now,
    attempts: Math.max(attempts ?? 1, prev?.attempts ?? 0),
    lastOk: true,
    lastReason: prev?.lastReason ?? 'passed',
    lastCode: prev?.lastCode,
    updatedAt: now,
  };
  saveProgress(map, courseId);
  return map;
}

export function isComplete(map: ProgressMap, lessonId: string): boolean {
  return Boolean(map[lessonId]?.completedAt);
}

export type LearnAccess = {
  /** True when paid levels (4–10) may be opened. */
  premium?: boolean;
};

/**
 * Every earlier playable lesson in the same level is complete. A level's first
 * lesson is therefore always open, so a student can jump straight to the topic
 * they came for (e.g. loops) instead of clearing every level before it.
 */
export function isOpenWithinLevel(
  course: LearnCourse,
  lesson: LearnLesson,
  map: ProgressMap,
): boolean {
  if (!lesson.playable) return false;
  const level = findLevelForLesson(course, lesson.id);
  if (!level) return false;
  const index = level.lessons.findIndex((item) => item.id === lesson.id);
  return level.lessons
    .slice(0, index)
    .filter((item) => item.playable)
    .every((item) => isComplete(map, item.id));
}

export function playableLessonIndex(course: LearnCourse, lessonId: string): number {
  return flattenLessons(course)
    .filter((item) => item.lesson.playable)
    .findIndex((item) => item.lesson.id === lessonId);
}

/** Highest playable-lesson index the student has already completed, or -1. */
export function highestReachedPlayableIndex(course: LearnCourse, map: ProgressMap): number {
  const playable = flattenLessons(course).filter((item) => item.lesson.playable);
  let max = -1;
  for (let i = 0; i < playable.length; i++) {
    if (isComplete(map, playable[i]!.lesson.id)) max = i;
  }
  return max;
}

/**
 * Free levels from here on need a (free) account so progress syncs across
 * devices. A paid lesson is not covered here: the player asks for the same
 * account before it shows the paywall, including a direct open of level 4.
 */
export const ACCOUNT_REQUIRED_FROM_LEVEL = 3;

export function levelNeedsAccount(level: { number: number }): boolean {
  return level.number >= ACCOUNT_REQUIRED_FROM_LEVEL;
}

export function isLessonUnlocked(
  course: LearnCourse,
  lesson: LearnLesson,
  map: ProgressMap,
  access: LearnAccess = {},
): boolean {
  if (!lesson.playable) return false;
  const level = findLevelForLesson(course, lesson.id);
  if (level && !level.free && !access.premium) return false;
  if (isOpenWithinLevel(course, lesson, map)) return true;
  const index = playableLessonIndex(course, lesson.id);
  return index >= 0 && index <= highestReachedPlayableIndex(course, map);
}

function firstIncomplete(
  levels: LearnCourse['levels'],
  map: ProgressMap,
): { levelSlug: string; lessonSlug: string } | null {
  for (const level of levels) {
    for (const lesson of level.lessons) {
      if (!lesson.playable) continue;
      if (!isComplete(map, lesson.id)) {
        return { levelSlug: level.slug, lessonSlug: lesson.slug };
      }
    }
  }
  return null;
}

/**
 * Continue follows the syllabus. Drill levels are on the map (and are the
 * Next button inside the player) but they do not pull a student off a
 * syllabus lesson they have already started. Once the syllabus is done,
 * Continue moves into the drills.
 */
export function nextIncomplete(
  course: LearnCourse,
  map: ProgressMap,
): { levelSlug: string; lessonSlug: string } | null {
  const syllabus = firstIncomplete(
    course.levels.filter((level) => !level.drill),
    map,
  );
  if (syllabus) return syllabus;
  return firstIncomplete(
    course.levels.filter((level) => level.drill),
    map,
  );
}

export function levelCompletedCount(level: { lessons: LearnLesson[] }, map: ProgressMap): number {
  return level.lessons.filter((lesson) => lesson.playable && isComplete(map, lesson.id)).length;
}

export function playableCount(level: { lessons: LearnLesson[] }): number {
  return level.lessons.filter((lesson) => lesson.playable).length;
}

function earlierIso(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  return a <= b ? a : b;
}

export function mergeLesson(a: LessonProgress, b: LessonProgress): LessonProgress {
  const completedAt = earlierIso(a.completedAt, b.completedAt);
  const attempts = Math.max(a.attempts ?? 0, b.attempts ?? 0);
  const aTs = a.updatedAt || a.completedAt || '';
  const bTs = b.updatedAt || b.completedAt || '';
  const newer = bTs > aTs ? b : a;
  const updatedAt = bTs > aTs ? b.updatedAt || bTs : a.updatedAt || aTs;
  return {
    completedAt,
    attempts,
    lastOk: newer.lastOk ?? Boolean(completedAt),
    lastReason: newer.lastReason,
    lastCode: capCode(newer.lastCode),
    updatedAt: updatedAt || undefined,
  };
}

export function mergeProgress(a: ProgressMap, b: ProgressMap): ProgressMap {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: ProgressMap = {};
  for (const id of ids) {
    const left = a[id];
    const right = b[id];
    if (!left && right) out[id] = { ...right };
    else if (right && left) out[id] = mergeLesson(left, right);
    else if (left) out[id] = { ...left };
  }
  return out;
}

/** Compare the merged state to stored values. updatedAt alone isn't a change. */
export function changedLessons(merged: ProgressMap, stored: ProgressMap): ProgressMap {
  const changes: ProgressMap = {};
  for (const [id, lesson] of Object.entries(merged)) {
    const prev = stored[id];
    if (
      !prev ||
      lesson.completedAt !== prev.completedAt ||
      lesson.attempts !== prev.attempts ||
      (lesson.lastOk ?? Boolean(lesson.completedAt)) !== (prev.lastOk ?? Boolean(prev.completedAt)) ||
      lesson.lastReason !== prev.lastReason ||
      lesson.lastCode !== prev.lastCode
    ) changes[id] = lesson;
  }
  return changes;
}

export type LearnProgressRecord = {
  lessonId: string;
  status: 'ATTEMPTED' | 'COMPLETED';
  attempts: number;
  lastOk: boolean;
  lastReason: string | null;
  lastCode: string | null;
  completedAt: Date | string | null;
  updatedAt: Date | string;
};

export function recordsToProgressMap(rows: LearnProgressRecord[]): ProgressMap {
  const map: ProgressMap = {};
  for (const row of rows) {
    map[row.lessonId] = {
      completedAt: row.completedAt ? new Date(row.completedAt).toISOString() : '',
      attempts: row.attempts,
      lastOk: row.lastOk,
      lastReason: row.lastReason ?? undefined,
      lastCode: row.lastCode ?? undefined,
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }
  return map;
}

export function parseLearnProgressBody(
  body: unknown,
  allowedIds: Set<string>,
): { ok: true; lessons: ProgressMap } | { ok: false; error: string; status: 400 | 422 } {
  if (!body || typeof body !== 'object' || !('lessons' in body)) {
    return { ok: false, error: 'Expected { lessons: { ... } }', status: 400 };
  }
  const rawLessons = (body as { lessons: unknown }).lessons;
  if (!rawLessons || typeof rawLessons !== 'object' || Array.isArray(rawLessons)) {
    return { ok: false, error: 'lessons must be an object', status: 400 };
  }
  const entries = Object.entries(rawLessons as Record<string, unknown>);
  if (entries.length === 0) {
    return { ok: false, error: 'lessons must not be empty', status: 422 };
  }
  const unknown = entries.map(([id]) => id).filter((id) => !allowedIds.has(id));
  if (unknown.length > 0) {
    return { ok: false, error: `Unknown lesson ids: ${unknown.join(', ')}`, status: 422 };
  }
  const map: ProgressMap = {};
  for (const [id, raw] of entries) {
    const parsed = parseLessonProgressValue(raw);
    if (!parsed) {
      return { ok: false, error: `Invalid progress for lesson ${id}`, status: 422 };
    }
    map[id] = parsed;
  }
  return { ok: true, lessons: map };
}

function parseLessonProgressValue(raw: unknown): LessonProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.attempts !== 'number' || !Number.isFinite(o.attempts) || o.attempts < 0) return null;
  const completedAt = typeof o.completedAt === 'string' ? o.completedAt : '';
  return {
    completedAt,
    attempts: Math.floor(o.attempts),
    lastOk: typeof o.lastOk === 'boolean' ? o.lastOk : undefined,
    lastReason: typeof o.lastReason === 'string' ? o.lastReason.slice(0, 80) : undefined,
    lastCode: typeof o.lastCode === 'string' ? capCode(o.lastCode) : undefined,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : undefined,
  };
}

export function progressMapToApiLessons(map: ProgressMap): Record<string, LessonProgress & { status: 'ATTEMPTED' | 'COMPLETED' }> {
  const out: Record<string, LessonProgress & { status: 'ATTEMPTED' | 'COMPLETED' }> = {};
  for (const [id, lesson] of Object.entries(map)) {
    out[id] = {
      ...lesson,
      status: isComplete(map, id) ? 'COMPLETED' : 'ATTEMPTED',
    };
  }
  return out;
}
