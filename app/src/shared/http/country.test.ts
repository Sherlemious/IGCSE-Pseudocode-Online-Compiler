import { afterEach, describe, expect, it } from 'vitest';
import { requestCountry } from './country';

const CTX = Symbol.for('__cloudflare-context__');
const store = globalThis as Record<symbol, unknown>;
const header = (value: string) => new Headers({ 'cf-ipcountry': value });

afterEach(() => {
  delete store[CTX];
});

describe('requestCountry', () => {
  it('trusts Cloudflare over a header the visitor could send', () => {
    store[CTX] = { cf: { country: 'DE' } };
    expect(requestCountry(header('IN'))).toBe('DE');
    store[CTX] = { cf: {} };
    expect(requestCountry(header('IN'))).toBeNull();
  });

  it('reads the header elsewhere, ignoring unknown and Tor', () => {
    expect(requestCountry(header('in'))).toBe('IN');
    for (const bad of ['XX', 'T1', 'India']) expect(requestCountry(header(bad))).toBeNull();
    expect(requestCountry(new Headers())).toBeNull();
  });
});
