import { afterEach, describe, expect, it, vi } from 'vitest';
import { hydrateLearnProgress } from './progressSync';
import { COURSE_ID } from './types';

afterEach(() => vi.unstubAllGlobals());

describe('Learn progress sync', () => {
  it('uploads just one changed lesson out of forty, then skips a clean sync', async () => {
    const entry = { completedAt: '', attempts: 1, lastOk: false };
    const lessons = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [String(i), entry]));
    const local = { ...lessons, '3': { ...entry, attempts: 2 } };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(local), setItem: vi.fn() });
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ lessons }) });
    vi.stubGlobal('fetch', fetch);
    await hydrateLearnProgress();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ courseId: COURSE_ID, lessons: { '3': local['3'] } });
    lessons['3'] = local['3'];
    await hydrateLearnProgress();
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
