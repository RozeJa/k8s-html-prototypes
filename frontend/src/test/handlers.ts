// Výchozí MSW handlery podle docs/api.md. Testy přepisují jednotlivé odpovědi přes server.use().
import { http, HttpResponse } from 'msw';
import type { HistoryEntry, HistoryResponse } from '../api/types';
import {
  config,
  deployResults,
  history,
  logoutUrl,
  me,
  prototypeDetails,
  prototypes,
} from './fixtures';

/** Stejně jako backend: měnící požadavek bez hlavičky dostane 403. */
function forbiddenWithoutPortalHeader(request: Request) {
  return request.headers.get('X-Portal-Request') === '1'
    ? null
    : HttpResponse.json({ message: 'Chybí hlavička X-Portal-Request.' }, { status: 403 });
}

/** Odpověď `GET /api/history` nad `entries`: filtr podle subdomény a intervalu `[from, to)`. */
export function historyResponse(entries: HistoryEntry[], request: Request): HistoryResponse {
  const query = new URL(request.url).searchParams;
  const subdomain = query.get('subdomain');
  const from = query.get('from');
  const to = query.get('to');
  // Porovnání přes Date, protože FE posílá hranice s místním posunem i v UTC.
  const matching = entries.filter(
    (e) =>
      (!subdomain || e.subdomain === subdomain) &&
      (!from || new Date(e.time) >= new Date(from)) &&
      (!to || new Date(e.time) < new Date(to)),
  );
  return {
    entries: matching,
    summary: {
      total: matching.length,
      failed: matching.filter((e) => e.outcome === 'NEUSPECH').length,
    },
  };
}

/** Odpověď `GET /api/history/subdomains`: každá subdoména jednou, včetně smazaných, podle abecedy. */
export function subdomainsOf(entries: HistoryEntry[]): string[] {
  return [...new Set(entries.map((e) => e.subdomain))].sort();
}

const notFound = () => HttpResponse.json({ message: 'Prototyp neexistuje.' }, { status: 404 });

export const handlers = [
  http.get('/api/me', () => HttpResponse.json(me)),
  http.post('/auth/logout', () => HttpResponse.json({ logoutUrl })),
  http.get('/api/config', () => HttpResponse.json(config)),

  http.get('/api/prototypes', () => HttpResponse.json(prototypes)),
  http.get('/api/prototypes/:id', ({ params }) => {
    const detail = prototypeDetails.find((p) => p.id === params.id);
    return detail ? HttpResponse.json(detail) : notFound();
  }),

  // Multipart handlery tělo nečtou, se souborem by v jsdom zatuhly. Odeslaná data ověří
  // captureFormData() z ./formData.
  http.post(
    '/api/prototypes',
    ({ request }) =>
      forbiddenWithoutPortalHeader(request) ?? HttpResponse.json(deployResults.newPrototypeOk),
  ),
  http.post(
    '/api/prototypes/:id/versions',
    ({ request }) =>
      forbiddenWithoutPortalHeader(request) ?? HttpResponse.json(deployResults.newVersionOk),
  ),
  http.post(
    '/api/prototypes/:id/current-version',
    ({ request }) =>
      forbiddenWithoutPortalHeader(request) ?? HttpResponse.json(deployResults.rollbackOk),
  ),
  http.delete(
    '/api/prototypes/:id',
    ({ request }) =>
      forbiddenWithoutPortalHeader(request) ?? HttpResponse.json(deployResults.deleteOk),
  ),

  http.get('/api/history', ({ request }) => HttpResponse.json(historyResponse(history, request))),
  http.get('/api/history/subdomains', () => HttpResponse.json(subdomainsOf(history))),
];
