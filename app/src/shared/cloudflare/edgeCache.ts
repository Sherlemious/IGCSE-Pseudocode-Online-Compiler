/**
 * Cloudflare does not cache a Worker response on its own. Public pages already
 * send `Cache-Control: s-maxage`, and OpenNext serves them from KV, but every
 * view still boots Next.js. This stores that response in the Cache API so the
 * next identical request returns before the handler runs.
 *
 * Only responses Next has already marked as shared (`s-maxage` or
 * `public, max-age`) are stored. API, admin, and platform routes are skipped:
 * several API handlers return the signed-in user and send no private cache header.
 */

/** Long enough that a popular URL is built once an hour, short enough that a catalog refresh is not stuck all day. */
export const EDGE_CACHE_MAX_SECONDS = 60 * 60;

const PRIVATE_PREFIXES = ['/api', '/admin', '/cdn-cgi'];

export type EdgeCacheStore = {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
};

function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Cache key for a shared GET, or null when this request must always reach the handler.
 * The key is a different URL from the visitor's so the variance (deploy id, RSC vs
 * document, markdown Accept) never leaks into the origin request.
 */
export function edgeCacheKey(request: Request, version: string): Request | null {
  if (request.method !== 'GET') return null;
  if (request.headers.has('authorization') || request.headers.has('range') || request.headers.has('next-action')) {
    return null;
  }
  const url = new URL(request.url);
  if (isPrivatePath(url.pathname)) return null;

  const rsc = request.headers.get('rsc') === '1';
  // Next puts the flight-request hash in `_rsc`. Without it, an RSC GET shares the
  // document URL and would be served the HTML.
  if (rsc && !url.searchParams.has('_rsc')) return null;

  const kind = [
    version || 'current',
    rsc ? 'rsc' : 'doc',
    request.headers.get('next-router-prefetch') === '1' ? 'prefetch' : '',
    request.headers.get('next-router-segment-prefetch') ?? '',
    (request.headers.get('accept') ?? '').includes('text/markdown') ? 'md' : 'html',
  ].join('\n');
  url.searchParams.set('__cf_edge', kind);
  return new Request(url.toString(), { method: 'GET' });
}

/** Cache-Control to store, capped, or null when the response is not shared. */
export function sharedCacheControl(header: string | null): string | null {
  if (!header) return null;
  if (/(^|,)\s*(private|no-store|no-cache)\b/i.test(header)) return null;
  const shared = /s-maxage=(\d+)/i.exec(header);
  const maxAge = /(?:^|,)\s*max-age=(\d+)/i.exec(header);
  const seconds = shared ? Number(shared[1]) : /\bpublic\b/i.test(header) && maxAge ? Number(maxAge[1]) : 0;
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return `public, s-maxage=${Math.min(seconds, EDGE_CACHE_MAX_SECONDS)}`;
}

/** A response safe to store, or null. Does not consume the original body. */
export function responseToCache(response: Response): Response | null {
  if (response.status !== 200) return null;
  if (response.headers.has('set-cookie')) return null;
  if (response.headers.has('x-nextjs-postponed')) return null;
  const vary = response.headers.get('vary') ?? '';
  if (/\bcookie\b/i.test(vary) || /\bauthorization\b/i.test(vary)) return null;
  const cacheControl = sharedCacheControl(response.headers.get('cache-control'));
  if (!cacheControl) return null;
  const headers = new Headers(response.headers);
  headers.set('cache-control', cacheControl);
  headers.delete('set-cookie');
  // Markdown vs HTML is already part of the cache key. Leaving Vary on a key
  // request that has no Accept header makes the Cache API miss.
  headers.delete('vary');
  return new Response(response.clone().body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function markHit(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('x-edge-cache', 'HIT');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function serveWithEdgeCache(
  request: Request,
  version: string,
  cache: EdgeCacheStore,
  origin: (request: Request) => Promise<Response>,
  waitUntil: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const key = edgeCacheKey(request, version);
  if (!key) return origin(request);

  try {
    const hit = await cache.match(key);
    if (hit) return markHit(hit);
  } catch {
    /* a cache read failure still serves the page */
  }

  const response = await origin(request);
  const stored = responseToCache(response);
  if (stored) {
    waitUntil(cache.put(key, stored).catch(() => undefined));
  }
  return response;
}
