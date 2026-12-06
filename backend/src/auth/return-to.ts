/** Keeps the login cookie with a few pending logins under the 4 kB browsers accept. */
const MAX_LENGTH = 512;

/**
 * A path on the portal to go to after login, otherwise `/`. `//host` and `/\host` would leave the
 * portal, and browsers drop tabs and line breaks from a URL, so `/<tab>/host` would too. Printable
 * ASCII is enough, because browsers send the path percent-encoded.
 */
export function safeReturnTo(value: unknown): string {
  const safe =
    typeof value === 'string' && value.length <= MAX_LENGTH && /^\/(?![/\\])[!-~]*$/.test(value);
  return safe ? value : '/';
}

/** `/auth/login` that brings the user back to `path` (path and query of the portal). */
export function loginPath(path: string): string {
  return path === '/' ? '/auth/login' : `/auth/login?returnTo=${encodeURIComponent(path)}`;
}
