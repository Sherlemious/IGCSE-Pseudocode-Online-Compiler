// Wraps the OpenNext worker to add the daily cron that Vercel ran from vercel.json,
// and to edge-cache responses Next has already marked public. Excluded from tsconfig:
// .open-next/worker.js only exists after `opennextjs-cloudflare build`.
import { default as handler } from './.open-next/worker.js';
import { serveWithEdgeCache } from './src/shared/cloudflare/edgeCache';

type Env = {
  CRON_SECRET?: string;
  /** Set by the version_metadata binding. A deploy changes it, so the edge cache misses immediately. */
  CF_VERSION_METADATA?: { id: string };
};

type WaitUntilCtx = { waitUntil(promise: Promise<unknown>): void };

const worker = {
  // Workers custom domains answer plain http too (Vercel used to redirect it), so
  // every page also existed at http://. Send those to https once, permanently.
  fetch(request: Request, env: Env, ctx: WaitUntilCtx) {
    const url = new URL(request.url);
    if (url.protocol === 'http:') {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    return serveWithEdgeCache(
      request,
      env.CF_VERSION_METADATA?.id || 'current',
      caches.default,
      (req) => handler.fetch(req, env as never, ctx as never),
      (promise) => ctx.waitUntil(promise),
    );
  },

  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    const request = new Request('https://cron.internal/api/cron/expire-passes', {
      headers: { authorization: `Bearer ${env.CRON_SECRET ?? ''}` },
    });
    ctx.waitUntil(handler.fetch(request, env, ctx));
  },
};

export default worker;
