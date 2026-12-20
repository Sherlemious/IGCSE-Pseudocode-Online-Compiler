import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PLAYGROUND_CODE_CHARS, parsePlaygroundCode, putPlaygroundSnapshot, saveLocalPlayground } from './playgroundSnapshot';

describe('parsePlaygroundCode', () => {
  it('accepts an empty program', () => {
    expect(parsePlaygroundCode('')).toBe('');
  });

  it('rejects non-strings', () => {
    expect(parsePlaygroundCode(null)).toBeNull();
    expect(parsePlaygroundCode(12)).toBeNull();
  });

  it('rejects programs over the size cap', () => {
    expect(parsePlaygroundCode('a'.repeat(MAX_PLAYGROUND_CODE_CHARS + 1))).toBeNull();
  });
});

describe('playground autosave', () => {
  const request = vi.fn();
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    vi.stubGlobal('fetch', request.mockReset().mockResolvedValue({ ok: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('coalesces repeated events and remembers successful saves across reloads', async () => {
    saveLocalPlayground('OUTPUT 1');
    const first = putPlaygroundSnapshot('a', 'OUTPUT 1');
    expect(putPlaygroundSnapshot('a', 'OUTPUT 1')).toBe(first);
    expect(await first).toBe(true);
    vi.resetModules();
    const reloaded = await import('./playgroundSnapshot');
    reloaded.saveLocalPlayground('OUTPUT 1');
    await reloaded.putPlaygroundSnapshot('a', 'OUTPUT 1');
    expect(request).toHaveBeenCalledTimes(1);
    await reloaded.putPlaygroundSnapshot('b', 'OUTPUT 1');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does not re-upload a restored draft and retries failed saves', async () => {
    saveLocalPlayground('original', 'a');
    await putPlaygroundSnapshot('a', 'original');
    expect(request).not.toHaveBeenCalled();
    saveLocalPlayground('');
    request.mockResolvedValueOnce({ ok: false }).mockRejectedValueOnce(new Error('offline'));
    expect(await putPlaygroundSnapshot('a', '')).toBe(false);
    expect(await putPlaygroundSnapshot('a', '')).toBe(false);
    expect(await putPlaygroundSnapshot('a', '')).toBe(true);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('serializes newer edits and never marks them synced on an older response', async () => {
    saveLocalPlayground('old');
    const old = putPlaygroundSnapshot('a', 'old');
    saveLocalPlayground('new');
    const latest = putPlaygroundSnapshot('a', 'new');
    expect(request).toHaveBeenCalledTimes(1);
    await Promise.all([old, latest]);
    await putPlaygroundSnapshot('a', 'new');
    expect(request.mock.calls.map(([, options]) => JSON.parse(options.body))).toEqual([
      { userId: 'a', code: 'old' }, { userId: 'a', code: 'new' },
    ]);
  });
});
