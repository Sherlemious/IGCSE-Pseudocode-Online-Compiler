import type { Session } from 'next-auth';
import { COURSE_ID, type LearnCourse } from './types';
import { flattenLessons } from './path';
import {
  loadProgress,
  mergeProgress,
  changedLessons,
  saveProgress,
  type ProgressMap,
} from './progress';

export type RemoteLearnProgress = {
  lessons: ProgressMap;
  premiumAccess: boolean;
};

// Browser memory only. Navigating between lessons shares even an unfinished GET.
const snapshots = new Map<string, {
  expires: number;
  request: Promise<RemoteLearnProgress | null>;
  writes: ProgressMap;
}>();
let activeScope: string | null = null;

export function learnProgressScope(user?: Session['user']): string | null {
  return user?.id
    ? JSON.stringify([user.id, user.role, user.plan, user.planTier, user.planExpiresAt, user.emailTrusted])
    : null;
}

export async function fetchLearnProgress(courseId: string = COURSE_ID): Promise<RemoteLearnProgress | null> {
  try {
    const res = await fetch(`/api/learn/progress?course=${encodeURIComponent(courseId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { lessons?: ProgressMap; premiumAccess?: boolean };
    if (!data.lessons || typeof data.lessons !== 'object' || Array.isArray(data.lessons)) return null;
    return {
      lessons: data.lessons,
      premiumAccess: Boolean(data.premiumAccess),
    };
  } catch {
    return null;
  }
}

export async function persistLearnProgress(
  lessons: ProgressMap,
  courseId: string,
  scope: string,
): Promise<void> {
  if (scope !== activeScope || Object.keys(lessons).length === 0) return;
  const snapshot = snapshots.get(courseId);
  // Don't re-upload the same changes while the save is in flight.
  if (snapshot) Object.assign(snapshot.writes, lessons);
  try {
    const res = await fetch('/api/learn/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId, lessons }),
    });
    if (!res.ok) throw new Error('Learn progress save failed');
    if (!snapshot) return;
    const saved = (await res.json()) as { lessons: ProgressMap };
    for (const [id, lesson] of Object.entries(lessons)) {
      // An older PUT may finish after a more recent attempt.
      if (snapshot.writes[id] === lesson && saved.lessons[id]) snapshot.writes[id] = saved.lessons[id];
    }
  } catch {
    // Reconcile unsaved local attempts against a fresh GET on the next visit.
    if (snapshot === snapshots.get(courseId)) snapshots.delete(courseId);
  }
}

export async function hydrateLearnProgress(
  course: LearnCourse,
  scope: string | null,
): Promise<{ progress: ProgressMap; premiumAccess: boolean | null }> {
  const courseId = course.id;
  if (scope !== activeScope) {
    snapshots.clear();
    activeScope = scope;
  }
  if (!scope) return { progress: loadProgress(courseId), premiumAccess: null };
  let snapshot = snapshots.get(courseId);
  if (!snapshot || snapshot.expires <= Date.now()) {
    snapshot = { request: fetchLearnProgress(courseId), expires: Date.now() + 60_000, writes: {} };
    snapshots.set(courseId, snapshot);
  }
  const remote = await snapshot.request;
  // Include attempts made while the request was in flight.
  const local = loadProgress(courseId);
  if (snapshot !== snapshots.get(courseId)) return { progress: local, premiumAccess: null };
  if (!remote) {
    snapshots.delete(courseId);
    return { progress: local, premiumAccess: null };
  }
  const stored = { ...remote.lessons, ...snapshot.writes };
  const merged = mergeProgress(local, stored);
  if (Object.keys(changedLessons(merged, local)).length) saveProgress(merged, courseId);
  // A retired lesson, misplaced id or expired plan must not block other saves.
  const changes = changedLessons(merged, stored);
  if (!Object.keys(changes).length) return { progress: merged, premiumAccess: remote.premiumAccess };
  const allowed: ProgressMap = {};
  for (const { level, lesson } of flattenLessons(course)) {
    if (lesson.playable && (level.free || remote.premiumAccess) && changes[lesson.id]) {
      allowed[lesson.id] = changes[lesson.id];
    }
  }
  void persistLearnProgress(allowed, courseId, scope);
  return { progress: merged, premiumAccess: remote.premiumAccess };
}
