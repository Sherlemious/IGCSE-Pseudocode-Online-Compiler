import { describe, expect, it, vi } from 'vitest';
import { edgeCacheKey, responseToCache, serveWithEdgeCache, sharedCacheControl } from './edgeCache';

const PAGE = 'https://pseudocode-compiler.sherlemious.com/practice';

function memoryCache() {
  const store = new Map<string, Response>();
  return {
    store,
    match(request: Request) {
      const hit = store.get(request.url);
      return Promise.resolve(hit ? hit.clone() : undefined);
    },
    put(request: Request, response: Response) {
      store.set(request.url, response);
      return Promise.resolve();
    },
  };
}

describe('sharedCacheControl', () => {
  it('caps a long s-maxage at one hour', () => {
    expect(sharedCacheControl('s-maxage=31536000')).toBe('public, s-maxage=3600');
    expect(sharedCacheControl('s-maxage=82472, stale-while-revalidate=2592000')).toBe('public, s-maxage=3600');
  });

  it('keeps a shorter shared lifetime', () => {
    expect(sharedCacheControl('public, s-maxage=120')).toBe('public, s-maxage=120');
  });

  it('refuses private, no-store, and user JSON with no shared lifetime', () => {
    expect(sharedCacheControl('private, no-cache, no-store, max-age=0, must-revalidate')).toBeNull();
    expect(sharedCacheControl('public, max-age=0, must-revalidate')).toBeNull();
    expect(sharedCacheControl(null)).toBeNull();
  });
});

describe('edgeCacheKey', () => {
  it('differs for the document, a flight request, markdown, and a new deploy', () => {
    const doc = edgeCacheKey(new Request(PAGE), 'v1')?.url;
    const flight = edgeCacheKey(new Request(`${PAGE}?_rsc=abc`, { headers: { rsc: '1' } }), 'v1')?.url;
    const markdown = edgeCacheKey(new Request(PAGE, { headers: { accept: 'text/markdown' } }), 'v1')?.url;
    const nextDeploy = edgeCacheKey(new Request(PAGE), 'v2')?.url;
    expect(doc).toBeTruthy();
    expect(new Set([doc, flight, markdown, nextDeploy]).size).toBe(4);
  });

  it('does not cache API, admin, or an RSC GET that shares the document URL', () => {
    expect(edgeCacheKey(new Request(`${PAGE.replace('/practice', '/api/auth/session')}`), 'v1')).toBeNull();
    expect(edgeCacheKey(new Request('https://pseudocode-compiler.sherlemious.com/api/questions'), 'v1')).toBeNull();
    expect(edgeCacheKey(new Request('https://pseudocode-compiler.sherlemious.com/admin'), 'v1')).toBeNull();
    expect(edgeCacheKey(new Request(PAGE, { headers: { rsc: '1' } }), 'v1')).toBeNull();
    expect(edgeCacheKey(new Request(PAGE, { method: 'POST' }), 'v1')).toBeNull();
  });
});

describe('serveWithEdgeCache', () => {
  it('stores a public page and serves the next view without the handler', async () => {
    const cache = memoryCache();
    const origin = vi.fn(
      async () => new Response('lesson', { headers: { 'cache-control': 's-maxage=86400', vary: 'Accept' } }),
    );
    const waitUntil = (promise: Promise<unknown>) => promise;

    const first = await serveWithEdgeCache(new Request(PAGE), 'v1', cache, origin, waitUntil);
    expect(await first.text()).toBe('lesson');
    expect(first.headers.get('x-edge-cache')).toBeNull();
    expect(origin).toHaveBeenCalledTimes(1);

    const second = await serveWithEdgeCache(new Request(PAGE), 'v1', cache, origin, waitUntil);
    expect(await second.text()).toBe('lesson');
    expect(second.headers.get('x-edge-cache')).toBe('HIT');
    expect(second.headers.get('cache-control')).toBe('public, s-maxage=3600');
    expect(second.headers.get('vary')).toBeNull();
    expect(origin).toHaveBeenCalledTimes(1);
  });

  it('does not store a signed-in or postponed response', async () => {
    const cache = memoryCache();
    const origin = vi.fn(async () =>
      new Response('mine', {
        headers: { 'cache-control': 's-maxage=86400', 'set-cookie': 'authjs.session-token=abc' },
      }),
    );
    const waitUntil = (promise: Promise<unknown>) => promise;
    await serveWithEdgeCache(new Request(PAGE), 'v1', cache, origin, waitUntil);
    await serveWithEdgeCache(new Request(PAGE), 'v1', cache, origin, waitUntil);
    expect(origin).toHaveBeenCalledTimes(2);
    expect(cache.store.size).toBe(0);

    const postponed = new Response('partial', {
      headers: { 'cache-control': 's-maxage=86400', 'x-nextjs-postponed': '1' },
    });
    expect(responseToCache(postponed)).toBeNull();
    expect(await postponed.text()).toBe('partial');
  });

  it('keeps a flight response off the document cache', async () => {
    const cache = memoryCache();
    const origin = vi.fn(async (request: Request) =>
      new Response(request.headers.get('rsc') === '1' ? 'flight' : 'html', {
        headers: { 'cache-control': 's-maxage=86400' },
      }),
    );
    const waitUntil = (promise: Promise<unknown>) => promise;
    const html = await serveWithEdgeCache(new Request(PAGE), 'v1', cache, origin, waitUntil);
    expect(await html.text()).toBe('html');

    const flight = await serveWithEdgeCache(
      new Request(`${PAGE}?_rsc=abc`, { headers: { rsc: '1', 'next-router-prefetch': '1' } }),
      'v1',
      cache,
      origin,
      waitUntil,
    );
    expect(await flight.text()).toBe('flight');
    expect(origin).toHaveBeenCalledTimes(2);
  });
});
