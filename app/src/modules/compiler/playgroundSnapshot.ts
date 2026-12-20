import { AUTOSAVE_KEY } from './constants';

/** Max stored playground program size (characters). */
export const MAX_PLAYGROUND_CODE_CHARS = 200_000;

// This marker applies to the exact text in AUTOSAVE_KEY. Invalidate it before
// changing that text, including edits made while signed out.
const SYNCED_USER_KEY = 'pseudocode_autosave_synced_user';
let confirmed: { userId: string; code: string } | undefined;
let pending: { userId: string; code: string; result: Promise<boolean> } | undefined;

export function saveLocalPlayground(code: string, fromCloudFor?: string): void {
  if (localStorage.getItem(AUTOSAVE_KEY) !== code) {
    localStorage.removeItem(SYNCED_USER_KEY);
    localStorage.setItem(AUTOSAVE_KEY, code);
  }
  if (fromCloudFor) {
    confirmed = { userId: fromCloudFor, code };
    localStorage.setItem(SYNCED_USER_KEY, fromCloudFor);
  }
}

export function parsePlaygroundCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length > MAX_PLAYGROUND_CODE_CHARS) return null;
  return value;
}

export async function fetchPlaygroundSnapshot(): Promise<string | null> {
  try {
    const res = await fetch('/api/playground');
    if (!res.ok) return null;
    const data = (await res.json()) as { code?: unknown };
    return typeof data.code === 'string' ? data.code : null;
  } catch {
    return null;
  }
}

async function postSnapshot(userId: string, code: string): Promise<boolean> {
  // An idle tab should not push its old copy after another tab saves an edit.
  if (confirmed?.userId === userId && confirmed.code === code) return true;
  try {
    if (localStorage.getItem(SYNCED_USER_KEY) === userId && localStorage.getItem(AUTOSAVE_KEY) === code) {
      confirmed = { userId, code };
      return true;
    }
    localStorage.removeItem(SYNCED_USER_KEY);
  } catch {
    /* A blocked local store should not disable cloud saves. */
  }
  confirmed = undefined;
  try {
    const res = await fetch('/api/playground', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, code }),
      keepalive: true,
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  confirmed = { userId, code };
  try {
    // A newer edit may have landed while the PUT was in flight.
    if (localStorage.getItem(AUTOSAVE_KEY) === code) localStorage.setItem(SYNCED_USER_KEY, userId);
  } catch {
    /* The cloud copy succeeded even if the marker could not be stored. */
  }
  return true;
}

export function putPlaygroundSnapshot(userId: string, code: string): Promise<boolean> {
  if (!userId || code.length > MAX_PLAYGROUND_CODE_CHARS) return Promise.resolve(false);
  if (pending?.userId === userId && pending.code === code) return pending.result;
  // visibilitychange and pagehide often fire together. Share the same PUT,
  // and serialize different drafts so a slower save cannot overwrite a newer one.
  const previous = pending;
  const save = () => postSnapshot(userId, code);
  const result = (previous ? previous.result.then(save) : save()).finally(() => {
    if (pending?.result === result) pending = undefined;
  });
  pending = { userId, code, result };
  return result;
}
