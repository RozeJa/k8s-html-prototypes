// Historie pro AK-18 a stránku Historie nasazení. Časy v komentářích jsou v Europe/Prague.
import { http, HttpResponse } from 'msw';
import type { HistoryEntry } from '../api/types';
import { historyEntry } from './fixtures';
import { historyResponse, subdomainsOf } from './handlers';
import { server } from './server';

const unavailable = 'Prototyp na subdoméně neodpověděl (HTTP 500).';

/**
 * AK-18: v listopadu 3 změny demo-klient (1 neúspěšná) a 1 úspěšná demo-b. Krajní listopadové
 * záznamy leží přesně na hranicích měsíce v místním čase, sousední těsně za nimi.
 */
export const ak18History: HistoryEntry[] = [
  // 1. 12. 2026 0:00, už prosinec
  historyEntry('d1', '2026-11-30T23:00:00Z', 'pdvorak', 'demo-b', 'NOVA_VERZE', 2),
  // 30. 11. 2026 23:59
  historyEntry('n4', '2026-11-30T22:59:00Z', 'jnovak', 'demo-klient', 'NAVRAT_VERZE', 1),
  // 12. 11. 2026 10:30
  historyEntry('n3', '2026-11-12T09:30:00Z', 'pdvorak', 'demo-b', 'NOVY_PROTOTYP', 1),
  // 3. 11. 2026 11:15
  historyEntry('n2', '2026-11-03T10:15:00Z', 'pdvorak', 'demo-klient', 'NOVA_VERZE', 3, unavailable),
  // 1. 11. 2026 0:00
  historyEntry('n1', '2026-10-31T23:00:00Z', 'jnovak', 'demo-klient', 'NOVA_VERZE', 2),
  // 31. 10. 2026 23:59, ještě říjen
  historyEntry('o3', '2026-10-31T22:59:00Z', 'jnovak', 'demo-klient', 'NOVY_PROTOTYP', 1),
  // 28. 10. 2026 13:00, smazaný prototyp
  historyEntry('o2', '2026-10-28T12:00:00Z', 'jnovak', 'demo-stary', 'SMAZANI', null),
  // 5. 10. 2026 13:20
  historyEntry('o1', '2026-10-05T11:20:00Z', 'jnovak', 'demo-stary', 'NOVY_PROTOTYP', 1),
];

/**
 * Backend historie nad `entries` (filtr jako skutečný backend). Vrací parametry všech dotazů
 * na `GET /api/history` v pořadí, v jakém přišly.
 */
export function historyBackend(entries: HistoryEntry[] = ak18History) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get('/api/history', ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json(historyResponse(entries, request));
    }),
    http.get('/api/history/subdomains', () => HttpResponse.json(subdomainsOf(entries))),
  );
  return {
    queries,
    last: () => queries.at(-1),
  };
}
