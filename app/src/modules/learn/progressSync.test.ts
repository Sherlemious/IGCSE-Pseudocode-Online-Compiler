import { afterEach, describe, expect, it, vi } from 'vitest';
import { hydrateLearnProgress } from './progressSync';
import { ALEVEL_COURSE_ID, COURSE_ID } from './types';
import { ALEVEL_9618, IGCSE_PAPER_2 } from './curriculum';
import { playableLessonIdSet } from './path';
import { loadProgress, markAttempt, markComplete, repairMisplacedAttempts, saveProgress } from './progress';

afterEach(() => vi.unstubAllGlobals());

describe('Learn progress sync', () => {
  it('uploads just one changed lesson out of forty, then skips a clean sync', async () => {
    const entry = { completedAt: '', attempts: 1, lastOk: false };
    const ids = [...playableLessonIdSet(IGCSE_PAPER_2)].slice(0, 40);
    const lessons = Object.fromEntries(ids.map((id) => [id, entry]));
    const local = { ...lessons, '1.1': { ...entry, attempts: 2 } };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(local), setItem: vi.fn() });
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ lessons }) });
    vi.stubGlobal('fetch', fetch);
    await hydrateLearnProgress(IGCSE_PAPER_2);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ courseId: COURSE_ID, lessons: { '1.1': local['1.1'] } });
    lessons['1.1'] = local['1.1'];
    await hydrateLearnProgress(IGCSE_PAPER_2);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('recovers misplaced attempts without losing A Level completions or blocking IGCSE sync', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const entry = { completedAt: '', attempts: 2, lastCode: 'OUTPUT 1' };
    saveProgress({ '1.1': entry, 'as1.1': entry, retired: entry, '4.1': entry }, COURSE_ID);
    markComplete('as1.1', 1, ALEVEL_COURSE_ID);
    repairMisplacedAttempts();
    repairMisplacedAttempts();
    expect(loadProgress(COURSE_ID)['as1.1']).toBeUndefined();
    const recovered = loadProgress(ALEVEL_COURSE_ID)['as1.1'];
    expect(recovered.completedAt).toBeTruthy();
    expect(recovered.attempts).toBe(2);
    expect(recovered.lastCode).toBe(entry.lastCode);
    markAttempt('as1.1', { lastCode: 'OUTPUT 2' }, ALEVEL_COURSE_ID);
    markComplete('as1.1', 1, ALEVEL_COURSE_ID);
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ lessons: {}, premiumAccess: false }) });
    vi.stubGlobal('fetch', fetch);
    await hydrateLearnProgress(IGCSE_PAPER_2);
    await hydrateLearnProgress(ALEVEL_9618);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ courseId: COURSE_ID, lessons: { '1.1': entry } });
    expect(JSON.parse(fetch.mock.calls[3][1].body)).toMatchObject({
      courseId: ALEVEL_COURSE_ID, lessons: { 'as1.1': { attempts: 3, lastCode: 'OUTPUT 2' } },
    });
  });
});
