import { vi } from 'vitest';

/**
 * jsdom navigaci neumí a `location.assign` nejde špehovat, proto se celé `location` nahradí.
 * `path` je adresa stránky v prohlížeči (cesta a query), testy jinak běží na `/`.
 */
export function mockLocationAssign(path = '/') {
  const assign = vi.fn();
  const url = new URL(path, window.location.origin);
  vi.stubGlobal('location', {
    ...window.location,
    href: url.href,
    pathname: url.pathname,
    search: url.search,
    assign,
  });
  return assign;
}
