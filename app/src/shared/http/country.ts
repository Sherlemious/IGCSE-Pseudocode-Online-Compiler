type CloudflareContext = { cf?: { country?: string } };

/**
 * The visitor's ISO 3166-1 alpha-2 country, or null when it isn't known. On
 * Cloudflare it comes from the request context, which a visitor can't set. The
 * `cf-ipcountry` header is only read elsewhere: send it by hand to try a
 * country in local development.
 */
export function requestCountry(headers: Headers): string | null {
  const context = (globalThis as Record<symbol, CloudflareContext | undefined>)[Symbol.for('__cloudflare-context__')];
  const code = (context ? context.cf?.country : headers.get('cf-ipcountry'))?.trim().toUpperCase();
  // XX is "unknown" and T1 is Tor.
  return code && /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : null;
}
