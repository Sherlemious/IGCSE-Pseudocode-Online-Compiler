import type { SavedTheme } from './themes';
import { parseCustomColors } from './validation';

const KEY = 'pseudocode-saved-themes';
const TTL_MS = 5 * 60_000;

/** One account per tab. An empty list is a valid cache hit. */
export function readThemeCache(userId: string): SavedTheme[] | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (stored?.userId !== userId || !(stored.expires > Date.now()) || !Array.isArray(stored.list)) return null;
    return stored.list.every((item: SavedTheme) =>
      typeof item?.id === 'string' && typeof item.name === 'string' && parseCustomColors(item.colors)
    ) ? stored.list : null;
  } catch {
    return null;
  }
}

export function cacheThemes(userId: string, list: SavedTheme[]): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ userId, list, expires: Date.now() + TTL_MS }));
  } catch {
    /* A blocked or full cache should not prevent editing themes. */
  }
}

export function clearThemeCache(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* storage disabled */ }
}
