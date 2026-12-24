'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** Per browser. Off by default: a wrong capital or space does not fail a lesson. */
const STRICT_KEY = 'learn_strict_checks';
const CHANGED_EVENT = 'learn-strict-checks-changed';

function read(): boolean {
  try {
    return localStorage.getItem(STRICT_KEY) === '1';
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED_EVENT, onChange);
  window.addEventListener('storage', onChange); // changed in another tab
  return () => {
    window.removeEventListener(CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Should lesson checks insist on exact capitals and spaces? */
export function useStrictChecks(): [boolean, (strict: boolean) => void] {
  const strict = useSyncExternalStore(subscribe, read, () => false);
  const setStrict = useCallback((next: boolean) => {
    try {
      if (next) localStorage.setItem(STRICT_KEY, '1');
      else localStorage.removeItem(STRICT_KEY);
    } catch {
      /* storage blocked: the setting cannot be kept */
    }
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }, []);
  return [strict, setStrict];
}
