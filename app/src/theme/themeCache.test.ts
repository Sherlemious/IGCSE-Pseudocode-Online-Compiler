import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cacheThemes, clearThemeCache, readThemeCache } from './themeCache';
import { DEFAULT_CUSTOM_COLORS } from './themes';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => data.get(key),
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('reuses saved themes only for the same account and expires them', () => {
  vi.useFakeTimers();
  const list = [{ id: 'a', name: 'My theme', colors: DEFAULT_CUSTOM_COLORS }];
  cacheThemes('first', list);
  expect(readThemeCache('first')).toEqual(list);
  expect(readThemeCache('second')).toBeNull();
  vi.advanceTimersByTime(300_000);
  expect(readThemeCache('first')).toBeNull();
});

it('caches an empty list and invalidates after a mutation', () => {
  cacheThemes('first', []);
  expect(readThemeCache('first')).toEqual([]);
  clearThemeCache();
  expect(readThemeCache('first')).toBeNull();
});
