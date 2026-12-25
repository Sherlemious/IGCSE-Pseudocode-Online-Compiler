import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROMPT_GAP_MS, canShowPrompt, closePrompt, openPrompt } from './promptGate';

const T = 1_800_000_000_000;

const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});
afterAll(() => vi.unstubAllGlobals());

describe('promptGate', () => {
  beforeEach(() => {
    openPrompt('reset', 0);
    closePrompt('reset', 0);
    store.clear();
  });

  it('lets the first prompt through, then one at a time', () => {
    expect(canShowPrompt(T)).toBe(true);
    openPrompt('save', T);
    expect(canShowPrompt(T + PROMPT_GAP_MS * 5)).toBe(false);
  });

  it('keeps quiet for a while after one closes', () => {
    openPrompt('save', T);
    closePrompt('save', T + 1000);
    expect(canShowPrompt(T + 2000)).toBe(false);
    expect(canShowPrompt(T + 1000 + PROMPT_GAP_MS)).toBe(true);
  });

  it('only the holder can free the slot', () => {
    openPrompt('save', T);
    closePrompt('survey', T);
    expect(canShowPrompt(T + PROMPT_GAP_MS * 5)).toBe(false);
  });

  it('a clock set backwards does not silence prompts for good', () => {
    openPrompt('save', T);
    closePrompt('save', T);
    expect(canShowPrompt(T - 86_400_000)).toBe(true);
  });
});
