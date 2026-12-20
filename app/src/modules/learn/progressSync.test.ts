import { afterEach, describe, expect, it, vi } from 'vitest';
import { hydrateLearnProgress, learnProgressScope, persistLearnProgress } from './progressSync';
import { ALEVEL_COURSE_ID, COURSE_ID } from './types';
import { ALEVEL_9618, IGCSE_PAPER_2 } from './curriculum';
import { playableLessonIdSet } from './path';
import { loadProgress, markAttempt, markComplete, repairMisplacedAttempts, saveProgress } from './progress';

afterEach(async () => {
  await hydrateLearnProgress(IGCSE_PAPER_2, null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Learn progress sync', () => {
  it('uploads just one changed lesson out of forty, then skips a clean sync', async () => {
    const entry = { completedAt: '', attempts: 1, lastOk: false };
    const ids = [...playableLessonIdSet(IGCSE_PAPER_2)].slice(0, 40);
    const lessons = Object.fromEntries(ids.map((id) => [id, entry]));
    const local = { ...lessons, '1.1': { ...entry, attempts: 2 } };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(local), setItem: vi.fn() });
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ lessons }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ lessons: { '1.1': local['1.1'] } }) });
    vi.stubGlobal('fetch', fetch);
    await hydrateLearnProgress(IGCSE_PAPER_2, 'student');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ courseId: COURSE_ID, lessons: { '1.1': local['1.1'] } });
    await hydrateLearnProgress(IGCSE_PAPER_2, 'student');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('shares reads until expiry, a plan change, an account switch or sign-out', async () => {
    vi.useFakeTimers();
    const user = { id: 'alice', role: 'STUDENT', plan: 'FREE' };
    const read = () => hydrateLearnProgress(IGCSE_PAPER_2, learnProgressScope(user));
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ lessons: {}, premiumAccess: user.plan !== 'FREE' }) });
    vi.stubGlobal('fetch', fetch);
    await Promise.all([read(), read()]);
    vi.advanceTimersByTime(59_999);
    await read();
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await read();
    user.plan = 'STUDENT';
    expect((await read()).premiumAccess).toBe(true);
    user.id = 'bob';
    await read();
    await hydrateLearnProgress(IGCSE_PAPER_2, null);
    await read();
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it('retries failed reads and saves without duplicating a pending attempt', async () => {
    let value = '{}';
    vi.stubGlobal('localStorage', { getItem: () => value, setItem: (_: string, v: string) => { value = v; } });
    const read = () => hydrateLearnProgress(IGCSE_PAPER_2, 'student');
    let fail!: () => void;
    const pending = new Promise((resolve) => { fail = () => resolve({ ok: false }); });
    const ok = { ok: true, json: async () => ({ lessons: {} }) };
    const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(ok)
      .mockReturnValueOnce(pending).mockResolvedValue(ok);
    vi.stubGlobal('fetch', fetch);
    await read();
    await read();
    const lessons = markAttempt('1.1', { lastCode: 'OUTPUT 2' }, COURSE_ID);
    const saving = persistLearnProgress(lessons, COURSE_ID, 'student');
    await read();
    expect(fetch).toHaveBeenCalledTimes(3);
    fail();
    await saving;
    await read();
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch.mock.calls[4][1].body).toBe(fetch.mock.calls[2][1].body);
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
    await hydrateLearnProgress(IGCSE_PAPER_2, 'student');
    await hydrateLearnProgress(ALEVEL_9618, 'student');
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ courseId: COURSE_ID, lessons: { '1.1': entry } });
    expect(JSON.parse(fetch.mock.calls[3][1].body)).toMatchObject({
      courseId: ALEVEL_COURSE_ID, lessons: { 'as1.1': { attempts: 3, lastCode: 'OUTPUT 2' } },
    });
  });
});
