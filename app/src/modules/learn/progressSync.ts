import { COURSE_ID } from './types';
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

export async function fetchLearnProgress(courseId: string = COURSE_ID): Promise<RemoteLearnProgress | null> {
  try {
    const res = await fetch(`/api/learn/progress?course=${encodeURIComponent(courseId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { lessons?: ProgressMap; premiumAccess?: boolean };
    if (!data.lessons || typeof data.lessons !== 'object') return { lessons: {}, premiumAccess: Boolean(data.premiumAccess) };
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
  courseId: string = COURSE_ID,
): Promise<void> {
  if (Object.keys(lessons).length === 0) return;
  try {
    await fetch('/api/learn/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId, lessons }),
    });
  } catch {
    /* localStorage remains the source of truth on this device */
  }
}

export async function hydrateLearnProgress(
  courseId: string = COURSE_ID,
): Promise<{ progress: ProgressMap; premiumAccess: boolean | null }> {
  const remote = await fetchLearnProgress(courseId);
  // Include attempts made while the request was in flight.
  const local = loadProgress(courseId);
  if (!remote) return { progress: local, premiumAccess: null };
  const merged = mergeProgress(local, remote.lessons);
  saveProgress(merged, courseId);
  void persistLearnProgress(changedLessons(merged, remote.lessons), courseId);
  return { progress: merged, premiumAccess: remote.premiumAccess };
}
