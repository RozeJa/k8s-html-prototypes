import type { Response } from 'supertest';

export interface SetCookie {
  name: string;
  value: string;
  /** Attribute names in lower case, flags (`HttpOnly`) as `true`. */
  attributes: Record<string, string | true>;
}

export function setCookies(res: Response): SetCookie[] {
  const raw = res.headers['set-cookie'] as string | string[] | undefined;
  return (Array.isArray(raw) ? raw : raw ? [raw] : []).map((line) => {
    const [pair, ...attrs] = line.split(';').map((s) => s.trim());
    const eq = pair.indexOf('=');
    return {
      name: pair.slice(0, eq),
      value: pair.slice(eq + 1),
      attributes: Object.fromEntries(
        attrs.filter(Boolean).map((a): [string, string | true] => {
          const i = a.indexOf('=');
          return i < 0 ? [a.toLowerCase(), true] : [a.slice(0, i).toLowerCase(), a.slice(i + 1)];
        }),
      ),
    };
  });
}

export function findSetCookie(res: Response, name: string): SetCookie | undefined {
  return setCookies(res).find((c) => c.name === name);
}

/** Seconds until the browser drops the cookie, `null` for a session cookie without lifetime. */
export function cookieLifetime(cookie: SetCookie, now = Date.now()): number | null {
  const maxAge = cookie.attributes['max-age'];
  if (typeof maxAge === 'string') return Number(maxAge);
  const expires = cookie.attributes['expires'];
  if (typeof expires === 'string') return Math.round((Date.parse(expires) - now) / 1000);
  return null;
}

/** The cookie tells the browser to delete it. */
export function isCleared(cookie: SetCookie): boolean {
  const lifetime = cookieLifetime(cookie);
  return lifetime !== null && lifetime <= 0;
}

export function locationOf(res: Response): string {
  const location: unknown = res.headers['location'];
  return String(location);
}
