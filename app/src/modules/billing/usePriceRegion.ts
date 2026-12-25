'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { PriceRegion } from './ppp';

const GIVE_UP_MS = 3000;
let known: PriceRegion | null = null;
let asked = false;
const listeners = new Set<() => void>();

async function load() {
  if (asked) return;
  asked = true;
  let region: unknown;
  try {
    const res = await fetch('/api/billing/region', { signal: AbortSignal.timeout(GIVE_UP_MS) });
    if (res.ok) region = ((await res.json()) as { region?: unknown }).region;
  } catch {
    /* falls through to the list price */
  }
  known = region === 'in' || region === 'regional' ? region : 'list';
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/**
 * The visitor's price region, or null while it is being looked up (hold the
 * price back rather than show one that then changes). If the lookup fails it is
 * the list price, never less than checkout charges. One request per page load.
 */
export function usePriceRegion(enabled = true): PriceRegion | null {
  useEffect(() => {
    if (enabled) void load();
  }, [enabled]);
  return useSyncExternalStore(subscribe, () => known, () => null);
}
