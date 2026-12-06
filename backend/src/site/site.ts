import type { AppConfig } from '../config/config';

export type Site =
  { kind: 'portal' } | { kind: 'prototype'; subdomain: string } | { kind: 'unknown' };

/** Which site a request belongs to, by its Host header without the port, case-insensitive. */
export function resolveSite(
  host: string | undefined,
  config: Pick<AppConfig, 'portalHost' | 'prototypeDomain'>,
): Site {
  const name = (host ?? '').toLowerCase().replace(/:\d+$/, '');
  if (name === config.portalHost.toLowerCase()) return { kind: 'portal' };
  const suffix = `.${config.prototypeDomain.toLowerCase()}`;
  const subdomain = name.endsWith(suffix) ? name.slice(0, -suffix.length) : '';
  // Exactly one label: a.demo.<domain> is not a prototype.
  if (subdomain && !subdomain.includes('.')) return { kind: 'prototype', subdomain };
  return { kind: 'unknown' };
}
