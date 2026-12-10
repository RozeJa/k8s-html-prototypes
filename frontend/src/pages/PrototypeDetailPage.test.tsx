import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { DeployResult, HistoryEntry, PrototypeDetail } from '../api/types';
import { server } from '../test/server';
import { renderApp } from '../test/render';
import { deferred } from '../test/deferred';
import { demoKlient, deployResults, historyEntry, prototypes } from '../test/fixtures';
import { MONO, configWith, preventExternalNavigation } from '../test/uploadForm';

const PATH = `/prototypy/${demoKlient.id}`;
const ERROR = 'rgb(194, 38, 27)';
const OK = 'rgb(23, 112, 63)';

const main = () => screen.getByRole('main');
const findVersions = () => within(main()).findByRole('table', { name: 'Verze' });
const versionsTable = () => within(main()).getByRole('table', { name: 'Verze' });
const historyTable = () => within(main()).getByRole('table', { name: 'Historie' });
const bodyRows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole('cell');
const versionRow = (n: number) => within(versionsTable()).getByRole('row', { name: new RegExp(`^v${n}\\b`) });
const setCurrentButton = (n: number) => within(versionRow(n)).queryByRole('button', { name: 'Nastavit jako aktuální' });
const findProgress = () => within(main()).findByRole('region', { name: 'Průběh a výsledek nasazení' });
const deleteButton = () => within(main()).getByRole('button', { name: 'Smazat prototyp' });

/** Detail po změně: jiná aktuální verze a nový záznam na začátku historie. */
function changed(current: number | null, entry: HistoryEntry): PrototypeDetail {
  return {
    ...demoKlient,
    currentVersionNumber: current,
    versions: demoKlient.versions.map((v) => ({ ...v, current: v.number === current })),
    history: [entry, ...demoKlient.history],
  };
}

const rolledBack = changed(
  1,
  historyEntry('h8', '2026-12-06T10:00:00Z', 'jnovak', 'demo-klient', 'NAVRAT_VERZE', 1),
);
const rollbackFailed = changed(
  2,
  historyEntry('h8', '2026-12-06T10:00:00Z', 'jnovak', 'demo-klient', 'NAVRAT_VERZE', 1, deployResults.rollbackUnavailable.error!),
);
const deleteFailed = changed(
  2,
  historyEntry('h8', '2026-12-06T10:00:00Z', 'jnovak', 'demo-klient', 'SMAZANI', null, deployResults.deleteFailed.error!),
);

/** Backend se stavem: GET detailu vrací `detail`, akce ho může změnit. */
function backend() {
  const state = { detail: demoKlient };
  server.use(
    http.get('/api/prototypes/:id', ({ params }) => {
      if (params.id !== state.detail.id) return HttpResponse.json({ message: 'Prototyp neexistuje.' }, { status: 404 });
      return HttpResponse.json(state.detail);
    }),
  );
  return state;
}

/** Zachytí JSON tělo akce a odpoví `result`, po odpovědi backend přejde do stavu `next`. */
function action(
  method: 'post' | 'delete',
  path: string,
  result: DeployResult,
  { next, state, hold }: { next?: PrototypeDetail; state?: { detail: PrototypeDetail }; hold?: Promise<void> } = {},
) {
  const seen: { calls: number; body?: Record<string, unknown>; header?: string | null } = { calls: 0 };
  server.use(
    http[method](path, async ({ request }) => {
      seen.calls += 1;
      seen.header = request.headers.get('X-Portal-Request');
      const text = await request.text();
      seen.body = text ? JSON.parse(text) : {};
      if (hold) await hold;
      if (next && state) state.detail = next;
      return HttpResponse.json(result);
    }),
  );
  return seen;
}

const rollback = (result: DeployResult, options?: Parameters<typeof action>[3]) =>
  action('post', '/api/prototypes/:id/current-version', result, options);
const remove = (result: DeployResult, options?: Parameters<typeof action>[3]) =>
  action('delete', '/api/prototypes/:id', result, options);

async function openDeleteDialog(user: ReturnType<typeof renderApp>['user']) {
  await findVersions();
  await user.click(deleteButton());
  return screen.findByRole('dialog');
}

preventExternalNavigation();

describe('hlavička detailu', () => {
  it('ukáže subdoménu jako nadpis a odkaz na prototyp do nového panelu', async () => {
    renderApp(PATH);

    expect(await within(main()).findByRole('heading', { level: 1, name: 'demo-klient' })).toBeInTheDocument();
    const link = within(main()).getByRole('link', { name: /^demo-klient(\.proto\.localhost)?$/ });
    expect(link).toHaveAttribute('href', 'https://demo-klient.proto.localhost/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toMatch(/\bnoopener\b/);
  });

  it('ukáže, kdo a kdy prototyp založil', async () => {
    renderApp(PATH);
    await findVersions();

    expect(main()).toHaveTextContent(/založil\s+jnovak\W+20\. 10\. 2026 10:00/i);
  });

  it('„Nahrát novou verzi“ vede na formulář nové verze', async () => {
    const { user, router } = renderApp(PATH);
    await findVersions();

    const link = within(main()).getByRole('link', { name: 'Nahrát novou verzi' });
    expect(link).toHaveAttribute('href', `/prototypy/${demoKlient.id}/nova-verze`);
    await user.click(link);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/prototypy/${demoKlient.id}/nova-verze`));
  });

  it('nabízí „Smazat prototyp“ jako destruktivní akci', async () => {
    renderApp(PATH);
    await findVersions();

    expect(getComputedStyle(deleteButton()).color).toBe(ERROR);
  });

  it('subdoména v nadpisu je v JetBrains Mono', async () => {
    renderApp(PATH);

    const heading = await within(main()).findByRole('heading', { level: 1, name: 'demo-klient' });
    expect(getComputedStyle(within(heading).getByText('demo-klient')).fontFamily).toMatch(MONO);
  });
});

describe('verze (AK-21, FR-10)', () => {
  it('má sloupce číslo, kdo, kdy, popis, velikost a počet souborů', async () => {
    renderApp(PATH);
    const table = await findVersions();

    expect(
      within(table)
        .getAllByRole('columnheader')
        .slice(0, 6)
        .map((h) => h.textContent),
    ).toEqual(['Verze', 'Nahrál', 'Nahráno', 'Popis', 'Velikost', 'Soubory']);
  });

  it('ukáže 3 verze od nejvyšší s autorem, časem, popisem, velikostí a počtem souborů', async () => {
    renderApp(PATH);
    const table = await findVersions();

    expect(bodyRows(table).map((row) => cells(row).map((c) => c.textContent))).toEqual([
      [expect.stringMatching(/^v3/), 'pdvorak', '3. 11. 2026 11:15', 'Nový ceník', '12,4 MB', '42', expect.anything()],
      [expect.stringMatching(/^v2/), 'jnovak', '1. 11. 2026 14:05', 'Úprava formuláře', '12 MB', '40', expect.anything()],
      [expect.stringMatching(/^v1/), 'jnovak', '20. 10. 2026 10:00', '', '512 kB', '3', expect.anything()],
    ]);
  });

  it('aktuální verze 2 nese štítek Aktuální, ostatní ne', async () => {
    renderApp(PATH);
    await findVersions();

    expect(within(versionRow(2)).getByText(/^aktuální$/i)).toBeInTheDocument();
    expect(within(versionRow(3)).queryByText(/^aktuální$/i)).not.toBeInTheDocument();
    expect(within(versionRow(1)).queryByText(/^aktuální$/i)).not.toBeInTheDocument();
  });

  it('„Nastavit jako aktuální“ je u verzí 3 a 1, u aktuální verze 2 chybí (UC-03 3a)', async () => {
    renderApp(PATH);
    await findVersions();

    expect(setCurrentButton(3)).toBeInTheDocument();
    expect(setCurrentButton(1)).toBeInTheDocument();
    expect(setCurrentButton(2)).not.toBeInTheDocument();
    expect(within(versionsTable()).getAllByRole('button', { name: 'Nastavit jako aktuální' })).toHaveLength(2);
  });

  it('číslo verze, login a čas jsou v JetBrains Mono', async () => {
    renderApp(PATH);
    await findVersions();

    for (const text of ['v3', 'pdvorak', '3. 11. 2026 11:15']) {
      expect(getComputedStyle(within(versionRow(3)).getByText(text)).fontFamily).toMatch(MONO);
    }
  });
});

describe('historie prototypu (AK-21)', () => {
  it('je pod verzemi', async () => {
    renderApp(PATH);
    const versions = await findVersions();

    expect(versions.compareDocumentPosition(historyTable()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('má sloupce čas, uživatel, akce, verze, výsledek a chyba', async () => {
    renderApp(PATH);
    await findVersions();

    expect(within(historyTable()).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Čas',
      'Uživatel',
      'Akce',
      'Verze',
      'Výsledek',
      'Chyba',
    ]);
  });

  it('ukáže 4 záznamy od nejnovějšího s českým názvem akce', async () => {
    renderApp(PATH);
    await findVersions();

    const rows = bodyRows(historyTable());
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => cells(row)[2].textContent)).toEqual([
      'Návrat na verzi',
      'Nová verze',
      'Nová verze',
      'Nový prototyp',
    ]);
    const [time, user, , version, outcome, error] = cells(rows[0]);
    expect(time).toHaveTextContent(/^4\. 11\. 2026 08:45$/);
    expect(user).toHaveTextContent(/^pdvorak$/);
    expect(version).toHaveTextContent(/^v2$/);
    expect(outcome).toHaveTextContent(/^úspěch$/i);
    expect(error.textContent).toBe('');
  });

  it('neúspěšný záznam ukáže výsledek neúspěch a chybu', async () => {
    renderApp('/prototypy/p-demo-b');
    await findVersions();

    const [, , action, version, outcome, error] = cells(bodyRows(historyTable())[0]);
    expect(action).toHaveTextContent(/^Nová verze$/);
    expect(version).toHaveTextContent(/^v2$/);
    expect(outcome).toHaveTextContent(/^neúspěch$/i);
    expect(error).toHaveTextContent('Prototyp na subdoméně neodpověděl (HTTP 500).');
  });
});

describe('načítání a chyby', () => {
  it('během načítání ukáže stav', async () => {
    const response = deferred();
    server.use(
      http.get('/api/prototypes/:id', async () => {
        await response.promise;
        return HttpResponse.json(demoKlient);
      }),
    );
    renderApp(PATH);

    expect(await within(main()).findByRole('status')).toHaveTextContent('Načítání…');
    response.resolve();
    expect(await findVersions()).toBeInTheDocument();
  });

  it.each(['p-neexistuje', 'p-demo-stary'])(
    'neexistující nebo smazaný prototyp (%s) ukáže hlášku z 404, žádné akce a odkaz na seznam',
    async (id) => {
      renderApp(`/prototypy/${id}`);

      expect(await within(main()).findByRole('alert')).toHaveTextContent('Prototyp neexistuje.');
      expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
      expect(within(main()).queryByRole('button', { name: 'Smazat prototyp' })).not.toBeInTheDocument();
      expect(within(main()).queryByRole('link', { name: 'Nahrát novou verzi' })).not.toBeInTheDocument();
      expect(within(main()).getByRole('link', { name: 'Zpět na seznam prototypů' })).toHaveAttribute('href', '/');
    },
  );

  it('chyba serveru ukáže hlášku z backendu', async () => {
    server.use(http.get('/api/prototypes/:id', () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 })));
    renderApp(PATH);

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Databáze neodpovídá.');
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
  });

  it('chyba opakovaného načtení nechá data a řekne, že se nepodařilo je obnovit', async () => {
    const { queryClient } = renderApp(PATH);
    await findVersions();

    server.use(http.get('/api/prototypes/:id', () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 })));
    await act(() => queryClient.refetchQueries({ queryKey: ['prototypes'] }));

    const alert = await within(main()).findByRole('alert');
    expect(alert).toHaveTextContent(/nepodařilo obnovit/);
    expect(alert).toHaveTextContent('Databáze neodpovídá.');
    expect(versionsTable()).toBeInTheDocument();
  });
});

describe('návrat na verzi (UC-03, FR-11)', () => {
  it('pošle číslo vybrané verze s hlavičkou X-Portal-Request a bez simulace', async () => {
    const seen = rollback(deployResults.rollbackOk);
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ versionNumber: 1 });
    expect(seen.header).toBe('1');
  });

  it('během požadavku ukáže „Probíhá nasazení“ a akce nejdou spustit znovu', async () => {
    const response = deferred();
    rollback(deployResults.rollbackOk, { hold: response.promise });
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    expect(await within(await findProgress()).findByText('Probíhá nasazení')).toBeInTheDocument();
    expect(setCurrentButton(1)).toBeDisabled();
    expect(setCurrentButton(3)).toBeDisabled();
    expect(deleteButton()).toBeDisabled();
    response.resolve();
    expect(await within(main()).findByRole('heading', { name: 'Aktuální je verze 1' })).toBeInTheDocument();
  });

  it('USPECH ukáže „Aktuální je verze 1“ a obnoví verze i historii', async () => {
    const state = backend();
    rollback(deployResults.rollbackOk, { state, next: rolledBack });
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    const progress = await findProgress();
    expect(await within(progress).findByRole('heading', { name: 'Aktuální je verze 1' })).toBeInTheDocument();
    await waitFor(() => expect(within(versionRow(1)).getByText(/^aktuální$/i)).toBeInTheDocument());
    expect(within(versionRow(2)).queryByText(/^aktuální$/i)).not.toBeInTheDocument();
    expect(setCurrentButton(1)).not.toBeInTheDocument();
    expect(setCurrentButton(2)).toBeInTheDocument();
    expect(bodyRows(historyTable())).toHaveLength(5);
    expect(bodyRows(versionsTable())).toHaveLength(3);
  });

  it('NEUSPECH ukáže chybu a kroky, aktuální zůstane verze 2 a historie se obnoví (AK-22)', async () => {
    const state = backend();
    rollback(deployResults.rollbackUnavailable, { state, next: rollbackFailed });
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    const progress = await findProgress();
    expect(await within(progress).findByRole('heading', { name: 'Návrat na verzi 1 se nezdařil' })).toBeInTheDocument();
    expect(within(progress).getByText(deployResults.rollbackUnavailable.error!)).toBeInTheDocument();
    expect(within(progress).getByRole('list', { name: 'Kroky nasazení' })).toBeInTheDocument();
    await waitFor(() => expect(bodyRows(historyTable())).toHaveLength(5));
    expect(within(versionRow(2)).getByText(/^aktuální$/i)).toBeInTheDocument();
    expect(cells(bodyRows(historyTable())[0])[4]).toHaveTextContent(/^neúspěch$/i);
  });

  it.each([
    ['409', () => HttpResponse.json({ message: 'Verze 1 už je aktuální.' }, { status: 409 }), 'Verze 1 už je aktuální.'],
    ['404', () => HttpResponse.json({ message: 'Verze neexistuje.' }, { status: 404 }), 'Verze neexistuje.'],
    ['výpadek sítě', () => HttpResponse.error(), 'Server je nedostupný.'],
  ])('chyba požadavku (%s) ukáže hlášku a verze zůstanou', async (_case, resolver, message) => {
    server.use(http.post('/api/prototypes/:id/current-version', resolver));
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    expect(await within(main()).findByRole('alert')).toHaveTextContent(message);
    expect(bodyRows(versionsTable())).toHaveLength(3);
    expect(setCurrentButton(1)).toBeEnabled();
  });
});

describe('smazání (UC-04, FR-12)', () => {
  it('dialog ukáže text z UC-04 se subdoménou v mono a tlačítka Zrušit a Smazat prototyp', async () => {
    const { user } = renderApp(PATH);

    const dialog = await openDeleteDialog(user);

    expect(dialog).toHaveTextContent('Smazat prototyp demo-klient včetně všech verzí? Subdoména se uvolní.');
    expect(getComputedStyle(within(dialog).getByText('demo-klient')).fontFamily).toMatch(MONO);
    expect(within(dialog).getByRole('button', { name: 'Zrušit' })).toBeInTheDocument();
    expect(getComputedStyle(within(dialog).getByRole('button', { name: 'Smazat prototyp' })).color).toBe(ERROR);
  });

  it.each([
    ['tlačítkem Zrušit', (user: ReturnType<typeof renderApp>['user'], dialog: HTMLElement) =>
      user.click(within(dialog).getByRole('button', { name: 'Zrušit' }))],
    ['klávesou Escape', (user: ReturnType<typeof renderApp>['user']) => user.keyboard('{Escape}')],
  ])('zavření dialogu %s nic nepošle a prototyp zůstane (AK-16)', async (_case, close) => {
    const seen = remove(deployResults.deleteOk);
    const { user, router } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await close(user, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(seen.calls).toBe(0);
    expect(router.state.location.pathname).toBe(PATH);
    expect(bodyRows(versionsTable())).toHaveLength(3);
    expect(bodyRows(historyTable())).toHaveLength(4);
  });

  it('po potvrzení pošle DELETE s hlavičkou a bez simulace', async () => {
    const seen = remove(deployResults.deleteOk);
    const { user } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.header).toBe('1');
    expect(seen.body?.simulate).toBeUndefined();
  });

  it('během mazání nejde smazat znovu ani měnit verzi', async () => {
    const response = deferred();
    remove(deployResults.deleteOk, { hold: response.promise });
    const { user } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleteButton()).toBeDisabled();
    expect(setCurrentButton(1)).toBeDisabled();
    response.resolve();
  });

  it('USPECH přejde na seznam s potvrzením a smazaný prototyp v něm není', async () => {
    let deleted = false;
    server.use(
      http.get('/api/prototypes', () =>
        HttpResponse.json(deleted ? prototypes.filter((p) => p.id !== demoKlient.id) : prototypes),
      ),
      http.delete('/api/prototypes/:id', () => {
        deleted = true;
        return HttpResponse.json(deployResults.deleteOk);
      }),
    );
    // Začíná na seznamu, aby byl v cache a po smazání se musel obnovit.
    const { user, router } = renderApp('/');
    await user.click(await within(main()).findByRole('row', { name: /^demo-klient/ }));
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    // Subdoména je v mono ve vlastním prvku, findByText by větu rozdělenou do prvků nenašel.
    expect(await within(main()).findByRole('status')).toHaveTextContent('Prototyp demo-klient byl smazán.');
    await waitFor(() => expect(within(main()).queryByRole('row', { name: /^demo-klient/ })).not.toBeInTheDocument());
    expect(within(main()).getByRole('row', { name: /^demo-b/ })).toBeInTheDocument();
  });

  it('NEUSPECH ukáže chybu, zůstane na detailu, obnoví historii a smazání jde zopakovat (AK-26)', async () => {
    const state = backend();
    remove(deployResults.deleteFailed, { state, next: deleteFailed });
    const { user, router } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    const progress = await findProgress();
    expect(await within(progress).findByRole('heading', { name: 'Smazání se nezdařilo' })).toBeInTheDocument();
    expect(within(progress).getByText(deployResults.deleteFailed.error!)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PATH);
    await waitFor(() => expect(bodyRows(historyTable())).toHaveLength(5));
    const [, , action, , outcome] = cells(bodyRows(historyTable())[0]);
    expect(action).toHaveTextContent(/^Smazání$/);
    expect(outcome).toHaveTextContent(/^neúspěch$/i);
    expect(deleteButton()).toBeEnabled();
  });

  it.each([
    ['500', () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 }), 'Databáze neodpovídá.'],
    ['výpadek sítě', () => HttpResponse.error(), 'Server je nedostupný.'],
  ])('chyba požadavku (%s) ukáže hlášku a zůstane na detailu', async (_case, resolver, message) => {
    server.use(http.delete('/api/prototypes/:id', resolver));
    const { user, router } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    expect(await within(main()).findByRole('alert')).toHaveTextContent(message);
    expect(router.state.location.pathname).toBe(PATH);
    expect(deleteButton()).toBeEnabled();
  });
});

describe('simulace chyby (demoFaults)', () => {
  it('bez demoFaults není volba simulace na stránce ani v dialogu smazání', async () => {
    const { user } = renderApp(PATH);
    await findVersions();

    expect(within(main()).queryByRole('radiogroup', { name: 'Simulace chyby' })).not.toBeInTheDocument();
    const dialog = await openDeleteDialog(user);
    expect(within(dialog).queryByRole('radiogroup', { name: 'Simulace chyby' })).not.toBeInTheDocument();
  });

  it('u návratu nabídne žádnou, nedostupnost a chybu zápisu, výchozí je žádná', async () => {
    configWith({ demoFaults: true });
    renderApp(PATH);

    const group = await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    expect(within(group).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'Žádná',
      'Nedostupnost',
      'Chyba zápisu',
    ]);
    expect(within(group).getByRole('radio', { name: 'Žádná' })).toBeChecked();
  });

  it.each([
    ['Nedostupnost', 'NEDOSTUPNOST'],
    ['Chyba zápisu', 'CHYBA_ZAPISU'],
  ])('u návratu se zvolená „%s“ odešle jako simulate=%s', async (label, value) => {
    configWith({ demoFaults: true });
    const seen = rollback(deployResults.rollbackUnavailable);
    const { user } = renderApp(PATH);
    const group = await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    await findVersions();

    await user.click(within(group).getByRole('radio', { name: label }));
    await user.click(setCurrentButton(1)!);

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ versionNumber: 1, simulate: value });
  });

  it('u návratu „Žádná“ simulate neposílá', async () => {
    configWith({ demoFaults: true });
    const seen = rollback(deployResults.rollbackOk);
    const { user } = renderApp(PATH);
    await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    await findVersions();

    await user.click(setCurrentButton(1)!);

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ versionNumber: 1 });
  });

  it('po dokončeném návratu se volba vrátí na „Žádná“ a další návrat simulaci neodešle (QE postřeh 4)', async () => {
    configWith({ demoFaults: true });
    const seen = rollback(deployResults.rollbackUnavailable);
    const { user } = renderApp(PATH);
    const group = await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    await findVersions();

    await user.click(within(group).getByRole('radio', { name: 'Nedostupnost' }));
    await user.click(setCurrentButton(1)!);

    await within(main()).findByRole('heading', { name: 'Návrat na verzi 1 se nezdařil' });
    expect(within(group).getByRole('radio', { name: 'Žádná' })).toBeChecked();
    await waitFor(() => expect(setCurrentButton(1)).toBeEnabled());
    await user.click(setCurrentButton(1)!);
    await waitFor(() => expect(seen.calls).toBe(2));
    expect(seen.body).toEqual({ versionNumber: 1 });
  });

  it('když návrat vůbec neproběhl (chyba požadavku), volba simulace zůstane', async () => {
    configWith({ demoFaults: true });
    server.use(http.post('/api/prototypes/:id/current-version', () => HttpResponse.error()));
    const { user } = renderApp(PATH);
    const group = await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    await findVersions();

    await user.click(within(group).getByRole('radio', { name: 'Nedostupnost' }));
    await user.click(setCurrentButton(1)!);

    await within(main()).findByRole('alert');
    expect(within(group).getByRole('radio', { name: 'Nedostupnost' })).toBeChecked();
  });

  it('v dialogu smazání nabídne žádnou a chybu mazání a zvolenou odešle jako CHYBA_MAZANI', async () => {
    configWith({ demoFaults: true });
    const seen = remove(deployResults.deleteFailed);
    const { user } = renderApp(PATH);
    await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    const dialog = await openDeleteDialog(user);

    const group = within(dialog).getByRole('radiogroup', { name: 'Simulace chyby' });
    expect(within(group).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'Žádná',
      'Chyba mazání',
    ]);
    expect(within(group).getByRole('radio', { name: 'Žádná' })).toBeChecked();
    await user.click(within(group).getByRole('radio', { name: 'Chyba mazání' }));
    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ simulate: 'CHYBA_MAZANI' });
  });

  it('v dialogu smazání „Žádná“ simulate neposílá', async () => {
    configWith({ demoFaults: true });
    const seen = remove(deployResults.deleteOk);
    const { user } = renderApp(PATH);
    await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body?.simulate).toBeUndefined();
  });
});

describe('fokus a ohlášení výsledku akce (review F04)', () => {
  /** Fokus je na stránce v oblasti, která obsahuje `target`, ne na `body`. */
  /** Živá oblast, kterou čtečka ohlásí při změně. */
  const announced = (progress: HTMLElement) => progress.querySelector('[aria-live="polite"]');
  const expectFocusAround = (target: HTMLElement) => {
    expect(main()).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toContainElement(target);
  };

  it('po „Nastavit jako aktuální“ přejde fokus na průběh a výsledek se ohlásí', async () => {
    rollback(deployResults.rollbackOk);
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    const progress = await findProgress();
    await waitFor(() => expectFocusAround(progress));
    await waitFor(() => expect(announced(progress)).toHaveTextContent('Aktuální je verze 1'));
    expectFocusAround(progress);
  });

  it('po potvrzení smazání přejde fokus na průběh a neúspěch se ohlásí s chybou', async () => {
    remove(deployResults.deleteFailed);
    const { user } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    const progress = await findProgress();
    await waitFor(() => expectFocusAround(progress));
    await waitFor(() => expect(announced(progress)).toHaveTextContent('Smazání se nezdařilo'));
    expect(announced(progress)).toHaveTextContent(deployResults.deleteFailed.error!);
    expectFocusAround(progress);
  });

  it('chyba požadavku: fokus je u hlášky', async () => {
    server.use(http.post('/api/prototypes/:id/current-version', () => HttpResponse.json({ message: 'Verze 1 už je aktuální.' }, { status: 409 })));
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    const alert = await within(main()).findByRole('alert');
    await waitFor(() => expectFocusAround(alert));
  });
});

describe('po chybě požadavku se detail znovu načte (review F04)', () => {
  it('409 u návratu: verzi mezitím nastavil někdo jiný, detail ukáže nový stav', async () => {
    const state = backend();
    server.use(
      http.post('/api/prototypes/:id/current-version', () => {
        state.detail = rolledBack;
        return HttpResponse.json({ message: 'Verze 1 už je aktuální.' }, { status: 409 });
      }),
    );
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Verze 1 už je aktuální.');
    await waitFor(() => expect(within(versionRow(1)).getByText(/^aktuální$/i)).toBeInTheDocument());
    expect(bodyRows(historyTable())).toHaveLength(5);
  });

  it('500 u smazání: historie ukáže záznam, který backend mezitím zapsal', async () => {
    const state = backend();
    server.use(
      http.delete('/api/prototypes/:id', () => {
        state.detail = deleteFailed;
        return HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 });
      }),
    );
    const { user } = renderApp(PATH);
    const dialog = await openDeleteDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Databáze neodpovídá.');
    await waitFor(() => expect(bodyRows(historyTable())).toHaveLength(5));
  });
});

describe('hláška o smazání jen jednou (review F04)', () => {
  /** Ze seznamu na detail demo-klient a smazat. Detail po smazání vrací 404. */
  async function deleteFromList(listHold?: Promise<void>, result: DeployResult = deployResults.deleteOk) {
    let deleted = false;
    server.use(
      http.get('/api/prototypes', async () => {
        if (!deleted) return HttpResponse.json(prototypes);
        if (listHold) await listHold;
        return HttpResponse.json(prototypes.filter((p) => p.id !== demoKlient.id));
      }),
      // Jinak výchozí handler.
      http.get('/api/prototypes/:id', ({ params }) =>
        deleted && params.id === demoKlient.id
          ? HttpResponse.json({ message: 'Prototyp neexistuje.' }, { status: 404 })
          : undefined,
      ),
      http.delete('/api/prototypes/:id', () => {
        deleted = true;
        return HttpResponse.json(result);
      }),
    );
    const view = renderApp('/');
    await view.user.click(await within(main()).findByRole('row', { name: /^demo-klient/ }));
    const dialog = await openDeleteDialog(view.user);
    await view.user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/'));
    expect(await within(main()).findByRole('status')).toHaveTextContent('Prototyp demo-klient byl smazán.');
    return view;
  }

  it('hláška zůstane vidět, ale po odchodu a návratu Zpět se znovu neukáže', async () => {
    const { router } = await deleteFromList();

    await waitFor(() => expect(router.state.location.state).toBeNull());
    // Router stav smaže hned, React překreslí až potom; kontrola bez čekání by nic neověřila.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(within(main()).getByRole('status')).toHaveTextContent('Prototyp demo-klient byl smazán.');

    await act(() => router.navigate('/historie'));
    await act(() => router.navigate(-1));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await within(main()).findByRole('row', { name: /^demo-b/ });
    expect(within(main()).queryByText(/byl smazán/)).not.toBeInTheDocument();
  });

  it('po přechodu na seznam je fokus na hlášce, ne na body (review F05)', async () => {
    await deleteFromList();

    const status = within(main()).getByRole('status');
    await waitFor(() => expect(status).toHaveFocus());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(status).toHaveFocus();
  });

  it('hláška si fokus nevezme zpět, když se seznam po obnovení překreslí', async () => {
    const listHold = deferred();
    const { queryClient } = await deleteFromList(listHold.promise);
    const row = within(main()).getByRole('row', { name: /^demo-b/ });
    act(() => row.focus());

    listHold.resolve();

    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(row).toHaveFocus();
  });

  it('smazaný prototyp zmizí ze seznamu hned, ne až po jeho obnovení', async () => {
    const listHold = deferred();
    await deleteFromList(listHold.promise);

    expect(within(main()).queryByRole('row', { name: /^demo-klient/ })).not.toBeInTheDocument();
    expect(within(main()).getByRole('row', { name: /^demo-b/ })).toBeInTheDocument();
    listHold.resolve();
  });

  it('upozornění a neúspěšné kroky smazání ukáže u hlášky (SVC-08, QE N1)', async () => {
    await deleteFromList(undefined, deployResults.deleteWithWarnings);

    expect(within(main()).getByText('Záznam v historii se nepodařilo zapsat.')).toBeInTheDocument();
    const failed = within(within(main()).getByRole('list', { name: 'Kroky s chybou' })).getAllByRole('listitem');
    expect(failed).toHaveLength(2);
    // Čísla kroků jako v logu výsledku, aby šlo poznat, kde smazání skončilo.
    expect(failed[0]).toHaveTextContent(/^02\s*chyba\s*Zapsat změnu do historie nasazení\s*Databáze neodpověděla\.$/);
    expect(failed[1]).toHaveTextContent(/^03\s*chyba\s*Odeslat notifikaci do Slacku\s*webhook vrátil HTTP 500$/);
    expect(getComputedStyle(within(failed[0]).getByText('chyba')).color).toBe(ERROR);
    expect(within(main()).queryByText('Smazat prototyp a uvolnit subdoménu')).not.toBeInTheDocument();
  });

  it('bez upozornění a chyb kroků ukáže jen hlášku o smazání', async () => {
    await deleteFromList();

    expect(within(main()).queryByRole('list', { name: 'Kroky s chybou' })).not.toBeInTheDocument();
    expect(within(main()).queryByText('Záznam v historii se nepodařilo zapsat.')).not.toBeInTheDocument();
  });

  it('detail smazaného prototypu se nevezme z mezipaměti', async () => {
    const { router } = await deleteFromList();

    await act(() => router.navigate(PATH));

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Prototyp neexistuje.');
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    expect(within(main()).queryByText(/nepodařilo obnovit/)).not.toBeInTheDocument();
  });
});

describe('pojistky z review F04', () => {
  afterEach(() => vi.useRealTimers());

  it('druhá akce měří čas znovu od nuly', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const responses = [deferred(), deferred()];
    let calls = 0;
    server.use(
      http.post('/api/prototypes/:id/current-version', async () => {
        await responses[calls++].promise;
        return HttpResponse.json(deployResults.rollbackUnavailable);
      }),
    );
    const { user } = renderApp(PATH);
    await findVersions();

    await user.click(setCurrentButton(1)!);
    const first = await findProgress();
    act(() => vi.advanceTimersByTime(65_000));
    expect(within(first).getByText('1:05')).toBeInTheDocument();
    responses[0].resolve();
    await within(main()).findByRole('heading', { name: 'Návrat na verzi 1 se nezdařil' });
    await waitFor(() => expect(setCurrentButton(3)).toBeEnabled());

    await user.click(setCurrentButton(3)!);

    const second = await findProgress();
    expect(await within(second).findByText('Probíhá nasazení')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1_000));
    expect(within(second).getByText('0:01')).toBeInTheDocument();
    responses[1].resolve();
  });

  it('dialog smazání má po otevření fokus na „Zrušit“', async () => {
    const { user } = renderApp(PATH);

    const dialog = await openDeleteDialog(user);

    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Zrušit' })).toHaveFocus());
  });

  it('během návratu nejde změnit simulaci', async () => {
    configWith({ demoFaults: true });
    const response = deferred();
    rollback(deployResults.rollbackOk, { hold: response.promise });
    const { user } = renderApp(PATH);
    const group = await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    await findVersions();

    await user.click(setCurrentButton(1)!);

    await findProgress();
    for (const radio of within(group).getAllByRole('radio')) expect(radio).toBeDisabled();
    response.resolve();
    await within(main()).findByRole('heading', { name: 'Aktuální je verze 1' });
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Nedostupnost' })).toBeEnabled());
  });

  it('výsledek v historii má barvu úspěchu a chyby', async () => {
    renderApp('/prototypy/p-demo-b');
    await findVersions();

    const outcomes = bodyRows(historyTable()).map((row) => cells(row)[4]);
    const ok = outcomes.find((c) => /^úspěch$/i.test(c.textContent ?? ''))!;
    const failed = outcomes.find((c) => /^neúspěch$/i.test(c.textContent ?? ''))!;
    expect(getComputedStyle(ok).color).toBe(OK);
    expect(getComputedStyle(failed).color).toBe(ERROR);
  });

  it.each([
    ['návrat', 'Návrat na verzi 1 se nezdařil.'],
    ['smazání', 'Smazání se nezdařilo.'],
  ])('chyba požadavku u akce %s začne větou „%s“', async (kind, sentence) => {
    const fail = () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 });
    server.use(http.post('/api/prototypes/:id/current-version', fail), http.delete('/api/prototypes/:id', fail));
    const { user } = renderApp(PATH);
    await findVersions();

    if (kind === 'návrat') {
      await user.click(setCurrentButton(1)!);
    } else {
      const dialog = await openDeleteDialog(user);
      await user.click(within(dialog).getByRole('button', { name: 'Smazat prototyp' }));
    }

    const alert = await within(main()).findByRole('alert');
    expect(alert.textContent?.startsWith(sentence)).toBe(true);
    expect(alert).toHaveTextContent('Databáze neodpovídá.');
  });
});
