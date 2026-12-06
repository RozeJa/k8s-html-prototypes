import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Action, HistoryEntry, HistoryResponse } from '../api/types';
import { server } from '../test/server';
import { renderApp } from '../test/render';
import { deferred } from '../test/deferred';
import { historyEntry } from '../test/fixtures';
import { ak18History, historyBackend } from '../test/history';
import { historyResponse } from '../test/handlers';
import { MONO } from '../test/uploadForm';

// Testy běží v Europe/Prague (vite.config.ts). Hranice období jsou půlnoci místního času.
const PATH = '/historie';
const NOVEMBER = new Date('2026-11-15T10:00:00Z');
const OK = 'rgb(47, 107, 58)';
const ERROR = 'rgb(180, 35, 24)';
const MUTED = 'rgb(107, 103, 92)';
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

type User = ReturnType<typeof renderApp>['user'];

const main = () => screen.getByRole('main');
const findTable = () => within(main()).findByRole('table');
const bodyRows = () => within(within(main()).getByRole('table')).getAllByRole('row').slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole('cell');
const monthSelect = () => within(main()).getByRole('combobox', { name: 'Měsíc' });
const subdomainSelect = () => within(main()).getByRole('combobox', { name: 'Subdoména' });
const fromField = () => within(main()).getByLabelText('Od') as HTMLInputElement;
const toField = () => within(main()).getByLabelText('Do') as HTMLInputElement;

/** Volba v selectu podle textu, měsíce může UI psát s velkým počátečním písmenem. */
async function choose(user: User, select: HTMLElement, option: string) {
  const name = new RegExp(`^${option}$`, 'i');
  await user.selectOptions(select, within(select).getByRole('option', { name }));
}

async function setDate(user: User, field: HTMLInputElement, value: string) {
  await user.clear(field);
  await user.type(field, value);
}

const normalized = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');
const containsSummary = (el: Element, text: string) =>
  new RegExp(`(^|[^\\d])${text}($|[^\\p{L}])`, 'u').test(normalized(el));

/** Nejhlubší prvek s textem souhrnu; čísla smějí být ve vlastních prvcích (mono). */
const findSummary = (text: string) =>
  within(main()).findByText(
    (_, el) =>
      !!el &&
      containsSummary(el, text) &&
      !Array.from(el.children).some((child) => containsSummary(child, text)),
  );

/** `from` a `to` jsou ISO 8601 a označují dané okamžiky (s posunem i v UTC). */
function expectPeriod(query: URLSearchParams | undefined, from: string, to: string) {
  for (const [name, expected] of [
    ['from', from],
    ['to', to],
  ]) {
    const value = query?.get(name) ?? '';
    expect(value, name).toMatch(ISO);
    expect(new Date(value).toISOString(), name).toBe(new Date(expected).toISOString());
  }
}

const respond = (body: HistoryResponse) =>
  server.use(http.get('/api/history', () => HttpResponse.json(body)));

/** `total` záznamů, z toho prvních `failed` neúspěšných. */
function entries(total: number, failed: number): HistoryEntry[] {
  return Array.from({ length: total }, (_, i) =>
    historyEntry(
      `e${i}`,
      new Date(Date.UTC(2026, 10, 28, 12) - i * 3_600_000).toISOString(),
      'jnovak',
      'demo-klient',
      'NOVA_VERZE',
      total - i,
      i < failed ? 'Prototyp na subdoméně neodpověděl (HTTP 500).' : null,
    ),
  );
}

beforeEach(() => {
  // Jen Date: časovače zůstanou skutečné, user-event a MSW na ně čekají.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOVEMBER);
});
afterEach(() => vi.useRealTimers());

describe('výchozí období je aktuální měsíc v místním čase', () => {
  it('v listopadu se ptá na [1. 11. 0:00, 1. 12. 0:00) místního času, bez filtru subdomény', async () => {
    const backend = historyBackend();
    renderApp(PATH);
    await findTable();

    expect(backend.queries).not.toHaveLength(0);
    expectPeriod(backend.last(), '2026-10-31T23:00:00Z', '2026-11-30T23:00:00Z');
    expect(backend.last()?.has('subdomain')).toBe(false);
  });

  it('filtr ukazuje listopad, období 1. až 30. 11. a všechny subdomény', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    expect(monthSelect()).toHaveDisplayValue(/^listopad 2026$/i);
    expect(fromField()).toHaveValue('2026-11-01');
    expect(toField()).toHaveValue('2026-11-30');
    expect(subdomainSelect()).toHaveDisplayValue('Všechny');
  });

  it.each([
    ['březen (přechod na letní čas)', '2026-03-15T12:00:00Z', 'březen 2026', '2026-02-28T23:00:00Z', '2026-03-31T22:00:00Z'],
    ['říjen (přechod na zimní čas)', '2026-10-15T12:00:00Z', 'říjen 2026', '2026-09-30T22:00:00Z', '2026-10-31T23:00:00Z'],
    ['1. 12. 0:30 místního času, v UTC ještě listopad', '2026-11-30T23:30:00Z', 'prosinec 2026', '2026-11-30T23:00:00Z', '2026-12-31T23:00:00Z'],
  ])('%s', async (_, now, month, from, to) => {
    vi.setSystemTime(new Date(now));
    const backend = historyBackend();
    renderApp(PATH);

    // Březen v datech záznamy nemá, čeká se na dotaz, ne na tabulku.
    await waitFor(() => expectPeriod(backend.last(), from, to));
    expect(monthSelect()).toHaveDisplayValue(new RegExp(`^${month}$`, 'i'));
  });
});

describe('AK-18 souhrn a filtr za listopad', () => {
  it('listopad ukáže 4 záznamy a souhrn 4 změny, 1 neúspěšná', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    expect(bodyRows()).toHaveLength(4);
    expect(await findSummary('4 změny, 1 neúspěšná')).toBeInTheDocument();
  });

  it('záznamy na hranicích měsíce v místním čase patří do listopadu, sousední ne', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    const times = bodyRows().map((row) => cells(row)[0].textContent);
    expect(times).toEqual(['30. 11. 2026 23:59', '12. 11. 2026 10:30', '3. 11. 2026 11:15', '1. 11. 2026 00:00']);
  });

  it('listopad a demo-klient ukáže 3 záznamy a souhrn 3 změny, 1 neúspěšná', async () => {
    const backend = historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    await choose(user, subdomainSelect(), 'demo-klient');

    await waitFor(() => expect(backend.last()?.get('subdomain')).toBe('demo-klient'));
    expectPeriod(backend.last(), '2026-10-31T23:00:00Z', '2026-11-30T23:00:00Z');
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(bodyRows().every((row) => cells(row)[2].textContent === 'demo-klient')).toBe(true);
    expect(await findSummary('3 změny, 1 neúspěšná')).toBeInTheDocument();
  });

  it('volba „Všechny“ filtr subdomény zruší a parametr subdomain nepošle', async () => {
    const backend = historyBackend();
    const { user } = renderApp(PATH);
    await findTable();
    await choose(user, subdomainSelect(), 'demo-klient');
    await waitFor(() => expect(bodyRows()).toHaveLength(3));

    await choose(user, subdomainSelect(), 'Všechny');

    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    expect(backend.last()?.has('subdomain')).toBe(false);
    expect(await findSummary('4 změny, 1 neúspěšná')).toBeInTheDocument();
  });
});

describe('filtr subdomény', () => {
  it('nabízí „Všechny“ a subdomény z historie včetně smazaných', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    await waitFor(() =>
      expect(within(subdomainSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual([
        'Všechny',
        'demo-b',
        'demo-klient',
        'demo-stary',
      ]),
    );
  });

  it('smazaný prototyp: říjen a demo-stary ukáže jeho 2 záznamy včetně smazání', async () => {
    const backend = historyBackend();
    const { user } = renderApp(PATH);
    await findTable();
    await waitFor(() => expect(within(subdomainSelect()).getAllByRole('option')).toHaveLength(4));

    await choose(user, monthSelect(), 'říjen 2026');
    await choose(user, subdomainSelect(), 'demo-stary');

    await waitFor(() => expect(backend.last()?.get('subdomain')).toBe('demo-stary'));
    expectPeriod(backend.last(), '2026-09-30T22:00:00Z', '2026-10-31T23:00:00Z');
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
    expect(bodyRows().map((row) => cells(row)[3].textContent)).toEqual(['Smazání', 'Nový prototyp']);
    expect(await findSummary('2 změny, 0 neúspěšných')).toBeInTheDocument();
  });
});

describe('rychlá volba měsíce', () => {
  it.each([
    ['březen 2026', '2026-03-01', '2026-03-31', '2026-02-28T23:00:00Z', '2026-03-31T22:00:00Z'],
    ['říjen 2026', '2026-10-01', '2026-10-31', '2026-09-30T22:00:00Z', '2026-10-31T23:00:00Z'],
  ])('%s se ptá na celý měsíc v místním čase přes přechod času', async (month, fromDay, toDay, from, to) => {
    const backend = historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    await choose(user, monthSelect(), month);

    await waitFor(() => expectPeriod(backend.last(), from, to));
    expect(fromField()).toHaveValue(fromDay);
    expect(toField()).toHaveValue(toDay);
  });

  it('říjen ukáže říjnové záznamy včetně 31. 10. 23:59 a souhrn', async () => {
    historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    await choose(user, monthSelect(), 'říjen 2026');

    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(cells(bodyRows()[0])[0]).toHaveTextContent(/^31\. 10\. 2026 23:59$/);
    expect(await findSummary('3 změny, 0 neúspěšných')).toBeInTheDocument();
  });
});

describe('období od-do', () => {
  it.each([
    ['přes přechod na letní čas', '2026-03-28', '2026-03-29', '2026-03-27T23:00:00Z', '2026-03-29T22:00:00Z'],
    ['den přechodu na zimní čas (25 hodin)', '2026-10-25', '2026-10-25', '2026-10-24T22:00:00Z', '2026-10-25T23:00:00Z'],
    ['uvnitř měsíce', '2026-11-10', '2026-11-20', '2026-11-09T23:00:00Z', '2026-11-20T23:00:00Z'],
  ])('%s: den „do“ patří do období celý', async (_, fromDay, toDay, from, to) => {
    const backend = historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    await setDate(user, fromField(), fromDay);
    await setDate(user, toField(), toDay);

    await waitFor(() => expectPeriod(backend.last(), from, to));
    expect(monthSelect()).toHaveDisplayValue(/^vlastní období$/i);
  });

  it('jeden den ukáže jen záznamy toho dne', async () => {
    historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    await setDate(user, fromField(), '2026-11-12');
    await setDate(user, toField(), '2026-11-12');

    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(cells(bodyRows()[0])[2]).toHaveTextContent(/^demo-b$/);
    expect(await findSummary('1 změna, 0 neúspěšných')).toBeInTheDocument();
  });

  it('začátek po konci je chyba u pole a dotaz s takovým obdobím neodejde', async () => {
    const backend = historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    await setDate(user, toField(), '2026-11-10');
    await setDate(user, fromField(), '2026-11-20');

    const invalid = () => [fromField(), toField()].filter((f) => f.getAttribute('aria-invalid') === 'true');
    await waitFor(() => expect(invalid()).not.toHaveLength(0));
    expect(invalid()[0]).toHaveAccessibleDescription(/\S/);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const inverted = backend.queries.filter(
      (q) => q.has('from') && q.has('to') && new Date(q.get('from')!) >= new Date(q.get('to')!),
    );
    expect(inverted).toHaveLength(0);
  });
});

describe('souhrn za období', () => {
  it.each([
    [0, 0, '0 změn, 0 neúspěšných'],
    [1, 1, '1 změna, 1 neúspěšná'],
    [1, 0, '1 změna, 0 neúspěšných'],
    [2, 0, '2 změny, 0 neúspěšných'],
    [3, 2, '3 změny, 2 neúspěšné'],
    [4, 1, '4 změny, 1 neúspěšná'],
    [4, 4, '4 změny, 4 neúspěšné'],
    [5, 5, '5 změn, 5 neúspěšných'],
    [12, 3, '12 změn, 3 neúspěšné'],
    [22, 2, '22 změn, 2 neúspěšné'],
  ])('celkem %i, neúspěšných %i: „%s“', async (total, failed, text) => {
    respond({ entries: entries(total, failed), summary: { total, failed } });
    renderApp(PATH);

    expect(await findSummary(text)).toBeInTheDocument();
  });
});

describe('tabulka záznamů', () => {
  it('má sloupce čas, uživatel, subdoména, akce, verze, výsledek a chyba', async () => {
    historyBackend();
    renderApp(PATH);
    const table = await findTable();

    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Čas',
      'Uživatel',
      'Subdoména',
      'Akce',
      'Verze',
      'Výsledek',
      'Chyba',
    ]);
  });

  it('neúspěšný záznam ukáže všechny údaje a chybu tak, jak přišla', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    expect(cells(bodyRows()[2]).map((c) => c.textContent)).toEqual([
      '3. 11. 2026 11:15',
      'pdvorak',
      'demo-klient',
      'Nová verze',
      'v3',
      'neúspěch',
      'Prototyp na subdoméně neodpověděl (HTTP 500).',
    ]);
  });

  it('úspěšný záznam má prázdnou chybu', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    expect(cells(bodyRows()[0]).map((c) => c.textContent)).toEqual([
      '30. 11. 2026 23:59',
      'jnovak',
      'demo-klient',
      'Návrat na verzi',
      'v1',
      'úspěch',
      '',
    ]);
  });

  it('ukáže záznamy v pořadí z API', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    expect(bodyRows().map((row) => cells(row)[2].textContent)).toEqual([
      'demo-klient',
      'demo-b',
      'demo-klient',
      'demo-klient',
    ]);
  });

  it.each<[Action, string]>([
    ['NOVY_PROTOTYP', 'Nový prototyp'],
    ['NOVA_VERZE', 'Nová verze'],
    ['NAVRAT_VERZE', 'Návrat na verzi'],
    ['SMAZANI', 'Smazání'],
  ])('akci %s ukáže česky „%s“', async (action, label) => {
    const entry = historyEntry('a1', '2026-11-05T09:00:00Z', 'jnovak', 'demo-klient', action, action === 'SMAZANI' ? null : 2);
    respond({ entries: [entry], summary: { total: 1, failed: 0 } });
    renderApp(PATH);
    await findTable();

    expect(cells(bodyRows()[0])[3]).toHaveTextContent(new RegExp(`^${label}$`));
  });

  it('smazání bez čísla verze má prázdnou verzi', async () => {
    const entry = historyEntry('a1', '2026-11-05T09:00:00Z', 'jnovak', 'demo-stary', 'SMAZANI', null);
    respond({ entries: [entry], summary: { total: 1, failed: 0 } });
    renderApp(PATH);
    await findTable();

    expect(cells(bodyRows()[0])[4]).toHaveTextContent(/^$/);
  });

  it('čas, uživatel, subdoména a verze jsou v IBM Plex Mono', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();
    const row = bodyRows()[2];

    for (const text of ['3. 11. 2026 11:15', 'pdvorak', 'demo-klient', 'v3']) {
      expect(getComputedStyle(within(row).getByText(text)).fontFamily, text).toMatch(MONO);
    }
  });

  it('výsledek má barvu úspěchu a chyby', async () => {
    historyBackend();
    renderApp(PATH);
    await findTable();

    expect(getComputedStyle(within(bodyRows()[0]).getByText('úspěch')).color).toBe(OK);
    expect(getComputedStyle(within(bodyRows()[2]).getByText('neúspěch')).color).toBe(ERROR);
  });
});

describe('záznamy jen ke čtení (AK-15, NFR-05)', () => {
  it('stránka nenabízí úpravu ani smazání záznamu', async () => {
    historyBackend();
    renderApp(PATH);
    const table = await findTable();

    const forbidden = /uprav|změnit|smaz|odstran|edit/i;
    for (const role of ['button', 'link', 'menuitem'] as const) {
      expect(within(main()).queryAllByRole(role, { name: forbidden }), role).toHaveLength(0);
    }
    expect(within(table).queryAllByRole('button')).toHaveLength(0);
    expect(within(table).queryAllByRole('checkbox')).toHaveLength(0);
  });
});

describe('stavy stránky', () => {
  it('během načítání ukáže „Načítání…“, pak záznamy', async () => {
    const hold = deferred();
    server.use(
      http.get('/api/history', async () => {
        await hold.promise;
        return HttpResponse.json({ entries: ak18History.slice(1, 5), summary: { total: 4, failed: 1 } });
      }),
    );
    renderApp(PATH);

    expect(await within(main()).findByRole('status')).toHaveTextContent('Načítání…');
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    hold.resolve();

    await findTable();
    expect(bodyRows()).toHaveLength(4);
  });

  it('prázdné období ukáže jednu větu místo tabulky a nulový souhrn', async () => {
    respond({ entries: [], summary: { total: 0, failed: 0 } });
    renderApp(PATH);

    expect(await within(main()).findByText(/žádné záznamy/i)).toBeInTheDocument();
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    expect(await findSummary('0 změn, 0 neúspěšných')).toBeInTheDocument();
  });

  it('chyba načtení ukáže hlášku z backendu, filtr zůstane', async () => {
    server.use(
      http.get('/api/history', () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 })),
    );
    renderApp(PATH);

    const alert = await within(main()).findByRole('alert');
    expect(alert).toHaveTextContent(/nepodařilo načíst/);
    expect(alert).toHaveTextContent('Databáze neodpovídá.');
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    expect(monthSelect()).toBeInTheDocument();
    expect(subdomainSelect()).toBeInTheDocument();
  });

  it('nedostupný server ukáže „Server je nedostupný.“', async () => {
    server.use(http.get('/api/history', () => HttpResponse.error()));
    renderApp(PATH);

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Server je nedostupný.');
  });

  it('chyba seznamu subdomén: hláška, záznamy se ukážou a filtr nabízí jen „Všechny“', async () => {
    historyBackend();
    server.use(
      http.get('/api/history/subdomains', () =>
        HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 }),
      ),
    );
    renderApp(PATH);

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Databáze neodpovídá.');
    await findTable();
    expect(bodyRows()).toHaveLength(4);
    expect(within(subdomainSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual(['Všechny']);
  });
});

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const yearOf = (iso: string | null) => (iso ? new Date(iso).getFullYear() : Infinity);

describe('rok psaný po číslicích (review F05)', () => {
  // Chromium hlásí hodnotu pole data po každé číslici roku. Backend roky pod 100 odmítne.
  function strictBackend() {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get('/api/history', ({ request }) => {
        const query = new URL(request.url).searchParams;
        queries.push(query);
        if (yearOf(query.get('from')) < 100 || yearOf(query.get('to')) < 100) {
          return HttpResponse.json({ message: 'Parametr from není platné datum.' }, { status: 400 });
        }
        return HttpResponse.json(historyResponse(ak18History, request));
      }),
    );
    return queries;
  }

  it.each([
    ['Od', fromField, '-11-10', '2026-11-09T23:00:00Z', '2026-11-30T23:00:00Z', 2],
    ['Do', toField, '-11-20', '2026-10-31T23:00:00Z', '2026-11-20T23:00:00Z', 3],
  ])('%s: nedopsaný rok dotaz nepošle, chybu neukáže a nechá předchozí výsledek', async (_, field, rest, from, to, rows) => {
    historyBackend();
    const queries = strictBackend();
    renderApp(PATH);
    await findTable();
    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    const before = queries.length;

    for (const year of ['0002', '0020', '0202']) {
      fireEvent.change(field(), { target: { value: `${year}${rest}` } });
      await settle();

      expect(queries, year).toHaveLength(before);
      expect(within(main()).queryByRole('alert'), year).not.toBeInTheDocument();
      expect(within(main()).queryByText(/po jeho konci/), year).not.toBeInTheDocument();
      expect(field(), year).not.toHaveAttribute('aria-invalid', 'true');
      expect(bodyRows(), year).toHaveLength(4);
      expect(await findSummary('4 změny, 1 neúspěšná')).toBeInTheDocument();
    }

    fireEvent.change(field(), { target: { value: `2026${rest}` } });

    await waitFor(() => expectPeriod(queries.at(-1), from, to));
    await waitFor(() => expect(bodyRows()).toHaveLength(rows));
    expect(queries.filter((q) => yearOf(q.get('from')) < 1000 || yearOf(q.get('to')) < 1000)).toHaveLength(0);
  });
});

describe('pojistky z review F05', () => {
  it('při změně filtru zůstane do příchodu odpovědi předchozí výsledek, ne „Načítání…“', async () => {
    const backend = historyBackend();
    const hold = deferred();
    server.use(
      http.get('/api/history', async ({ request }) => {
        const query = new URL(request.url).searchParams;
        backend.queries.push(query);
        if (query.has('subdomain')) await hold.promise;
        return HttpResponse.json(historyResponse(ak18History, request));
      }),
    );
    const { user } = renderApp(PATH);
    await findTable();
    await waitFor(() => expect(within(subdomainSelect()).getAllByRole('option')).toHaveLength(4));

    await choose(user, subdomainSelect(), 'demo-b');
    await waitFor(() => expect(backend.last()?.get('subdomain')).toBe('demo-b'));

    expect(within(main()).queryByText('Načítání…')).not.toBeInTheDocument();
    expect(bodyRows()).toHaveLength(4);
    hold.resolve();
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
  });

  it('kalendář nedovolí obrácené období: Od má max podle Do a Do min podle Od', async () => {
    historyBackend();
    const { user } = renderApp(PATH);
    await findTable();

    expect(fromField()).toHaveAttribute('max', '2026-11-30');
    expect(toField()).toHaveAttribute('min', '2026-11-01');

    await choose(user, monthSelect(), 'říjen 2026');

    expect(fromField()).toHaveAttribute('max', '2026-10-31');
    expect(toField()).toHaveAttribute('min', '2026-10-01');
  });

  it.each([
    [4, 1, '1 neúspěšná', ERROR],
    [3, 0, '0 neúspěšných', MUTED],
  ])('souhrn %i změn: část „%s“ má barvu chyby, jen když nějaká je', async (total, failed, part, color) => {
    respond({ entries: entries(total, failed), summary: { total, failed } });
    renderApp(PATH);
    await findTable();

    expect(getComputedStyle(within(main()).getByText(part)).color).toBe(color);
  });
});
