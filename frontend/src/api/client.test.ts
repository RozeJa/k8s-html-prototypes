import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../test/server';
import { checkErrors, deployResults, me } from '../test/fixtures';
import { mockLocationAssign } from '../test/location';
import { ApiError, apiDelete, apiGet, apiPost } from './client';

/** Zachytí poslední požadavek na danou cestu a odpoví podle `body`. */
function capture(method: 'post' | 'delete', path: string, body: unknown) {
  const seen: { request?: Request; text?: string } = {};
  server.use(
    http[method](path, async ({ request }) => {
      seen.request = request.clone();
      seen.text = await request.text();
      return HttpResponse.json(body as object);
    }),
  );
  return seen;
}

describe('API klient', () => {
  it('GET vrátí data z odpovědi', async () => {
    await expect(apiGet('/api/me')).resolves.toEqual(me);
  });

  it('POST s JSON nese X-Portal-Request: 1 a tělo jako JSON', async () => {
    const seen = capture('post', '/api/prototypes/:id/current-version', deployResults.rollbackOk);

    const result = await apiPost('/api/prototypes/p-demo-klient/current-version', { versionNumber: 1 });

    expect(result).toEqual(deployResults.rollbackOk);
    expect(seen.request?.headers.get('X-Portal-Request')).toBe('1');
    expect(seen.request?.headers.get('Content-Type')).toMatch(/application\/json/);
    expect(JSON.parse(seen.text ?? '')).toEqual({ versionNumber: 1 });
  });

  it('POST s FormData nese X-Portal-Request: 1 a jde jako multipart', async () => {
    const seen = capture('post', '/api/prototypes', deployResults.newPrototypeOk);
    const form = new FormData();
    form.set('subdomain', 'demo-novy');
    // Bez souboru: File z jsdom v multipart těle přes MSW v Node zatuhne, pro hlavičku není potřeba.
    form.set('description', 'První verze');

    await apiPost('/api/prototypes', form);

    expect(seen.request?.headers.get('X-Portal-Request')).toBe('1');
    expect(seen.request?.headers.get('Content-Type')).toMatch(/multipart\/form-data/);
  });

  it('DELETE nese X-Portal-Request: 1', async () => {
    const seen = capture('delete', '/api/prototypes/:id', deployResults.deleteOk);

    await apiDelete('/api/prototypes/p-demo-klient', {});

    expect(seen.request?.headers.get('X-Portal-Request')).toBe('1');
  });

  it('401 přesměruje na /auth/login', async () => {
    const assign = mockLocationAssign();
    server.use(http.get('/api/me', () => HttpResponse.json({ message: 'Nepřihlášen' }, { status: 401 })));

    void apiGet('/api/me').catch(() => {});

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login'));
  });

  it('401 předá v returnTo cestu a query stránky, na kterou se po přihlášení vrátit', async () => {
    const assign = mockLocationAssign('/historie?subdomena=demo-klient&od=2026-11-01');
    server.use(http.get('/api/me', () => HttpResponse.json({ message: 'Nepřihlášen' }, { status: 401 })));

    void apiGet('/api/me').catch(() => {});

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        `/auth/login?returnTo=${encodeURIComponent('/historie?subdomena=demo-klient&od=2026-11-01')}`,
      ),
    );
  });

  it('401 na hlavní stránce returnTo neposílá, backend se vrací na / sám', async () => {
    const assign = mockLocationAssign('/');
    server.use(http.get('/api/me', () => HttpResponse.json({ message: 'Nepřihlášen' }, { status: 401 })));

    void apiGet('/api/me').catch(() => {});

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login'));
  });

  it('401 u měnícího požadavku také přesměruje na /auth/login', async () => {
    const assign = mockLocationAssign();
    server.use(
      http.delete('/api/prototypes/:id', () => HttpResponse.json({ message: 'Nepřihlášen' }, { status: 401 })),
    );

    void apiDelete('/api/prototypes/p-demo-klient', {}).catch(() => {});

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login'));
  });

  it('422 skončí ApiError se stavem a seznamem chyb kontroly', async () => {
    server.use(http.post('/api/prototypes', () => HttpResponse.json(checkErrors, { status: 422 })));

    const error = await apiPost('/api/prototypes', new FormData()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, body: checkErrors });
  });

  it('chyba s { message } nese hlášku z backendu tak, jak přišla', async () => {
    const message = 'Kontrolu nelze dokončit, zkuste to znovu.';
    server.use(http.post('/api/prototypes', () => HttpResponse.json({ message }, { status: 503 })));

    const error = await apiPost('/api/prototypes', new FormData()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 503, message });
  });
});
