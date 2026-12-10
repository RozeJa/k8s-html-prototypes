import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PrototypeListItem } from '../api/types';
import { server } from '../test/server';
import { renderApp } from '../test/render';
import { demoB, demoKlient, prototypes, toListItem } from '../test/fixtures';

const main = () => screen.getByRole('main');
const findTable = () => within(main()).findByRole('table');
const findRow = (subdomain: string) => within(main()).findByRole('row', { name: new RegExp(subdomain) });
const dataRows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole('cell');

const listReturns = (items: PrototypeListItem[]) =>
  server.use(http.get('/api/prototypes', () => HttpResponse.json(items)));

// Odkaz na prototyp míří na jiný origin; jsdom navigaci neumí a jen by do konzole hlásil chybu.
// Jen u odkazů do nového panelu: Link z React Routeru při defaultPrevented nenaviguje.
const preventNavigation = (event: Event) => {
  if (event.target instanceof Element && event.target.closest('a[target="_blank"]')) event.preventDefault();
};
beforeEach(() => window.addEventListener('click', preventNavigation, true));
afterEach(() => window.removeEventListener('click', preventNavigation, true));
afterEach(() => window.getSelection()?.removeAllRanges());

describe('seznam prototypů (AK-20)', () => {
  it('má sloupce subdoména, aktuální verze, kdo a kdy nahrál', async () => {
    renderApp('/');
    const table = await findTable();

    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Subdoména',
      'Aktuální verze',
      'Nahrál',
      'Nahráno',
    ]);
  });

  it('ukáže demo-klient jako odkaz, verzi 2, jnovak a 1. 11.', async () => {
    renderApp('/');
    const [subdomain, version, uploadedBy, uploadedAt] = cells(await findRow('demo-klient'));

    const link = within(subdomain).getByRole('link', { name: 'demo-klient' });
    expect(link).toHaveAttribute('href', 'https://demo-klient.proto.localhost/');
    expect(subdomain).toHaveTextContent('↗');
    expect(version).toHaveTextContent(/^v2$/);
    expect(uploadedBy).toHaveTextContent(/^jnovak$/);
    expect(uploadedAt).toHaveTextContent(/^1\. 11\. 2026 14:05$/);
  });

  it('smazaný demo-stary v seznamu není', async () => {
    renderApp('/');
    const table = await findTable();

    expect(dataRows(table)).toHaveLength(2);
    expect(within(table).queryByText(/demo-stary/)).not.toBeInTheDocument();
  });

  it('ukáže všechny prototypy z API v pořadí, v jakém přišly, nic nefiltruje ani neřadí', async () => {
    const withoutVersion: PrototypeListItem = {
      id: 'p-demo-a',
      subdomain: 'demo-a',
      url: 'https://demo-a.proto.localhost/',
      currentVersion: null,
    };
    listReturns([toListItem(demoKlient), withoutVersion, toListItem(demoB)]);
    renderApp('/');
    const table = await findTable();

    expect(dataRows(table).map((row) => within(row).getByRole('link').textContent)).toEqual([
      expect.stringContaining('demo-klient'),
      expect.stringContaining('demo-a'),
      expect.stringContaining('demo-b'),
    ]);
  });

  it('prototyp bez aktuální verze ukáže „bez verze“ a prázdné kdo a kdy', async () => {
    listReturns([
      { id: 'p-demo-a', subdomain: 'demo-a', url: 'https://demo-a.proto.localhost/', currentVersion: null },
    ]);
    renderApp('/');
    const [, version, uploadedBy, uploadedAt] = cells(await findRow('demo-a'));

    expect(version).toHaveTextContent(/^bez verze$/);
    expect(uploadedBy.textContent).toBe('');
    expect(uploadedAt.textContent).toBe('');
  });

  it('odkaz na prototyp otevírá nový panel', async () => {
    renderApp('/');
    const link = within(await findRow('demo-klient')).getByRole('link', { name: 'demo-klient' });

    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toMatch(/\bnoopener\b/);
  });

  it('subdoména, verze, login a čas jsou v JetBrains Mono', async () => {
    renderApp('/');
    const row = await findRow('demo-klient');

    for (const text of ['demo-klient', 'v2', 'jnovak', '1. 11. 2026 14:05']) {
      expect(getComputedStyle(within(row).getByText(text)).fontFamily).toMatch(/^"?JetBrains Mono"?/);
    }
  });
});

describe('navigace', () => {
  it.each([
    ['demo-klient', demoKlient.id],
    ['demo-b', demoB.id],
  ])('klik na řádek %s otevře detail', async (subdomain, id) => {
    const { user, router } = renderApp('/');
    const row = await findRow(subdomain);

    await user.click(cells(row)[2]);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/prototypy/${id}`));
  });

  it('řádek jde otevřít i klávesnicí', async () => {
    const { user, router } = renderApp('/');
    const row = await findRow('demo-klient');

    row.focus();
    expect(row).toHaveFocus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(router.state.location.pathname).toBe(`/prototypy/${demoKlient.id}`));
  });

  it('klik na odkaz prototypu neotevře detail', async () => {
    const { user, router } = renderApp('/');
    const link = within(await findRow('demo-klient')).getByRole('link', { name: 'demo-klient' });

    await user.click(link);

    expect(router.state.location.pathname).toBe('/');
  });

  it('klik po označení textu v řádku neotevře detail, text jde kopírovat', async () => {
    const { router } = renderApp('/');
    const cell = cells(await findRow('demo-klient'))[2];
    const range = document.createRange();
    range.selectNodeContents(cell);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    // fireEvent, protože user.click by při stisku tlačítka výběr zrušil.
    fireEvent.click(cell);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(router.state.location.pathname).toBe('/');
  });

  it('Enter na odkazu prototypu neotevře detail', async () => {
    const { user, router } = renderApp('/');
    const link = within(await findRow('demo-klient')).getByRole('link', { name: 'demo-klient' });

    link.focus();
    await user.keyboard('{Enter}');

    expect(router.state.location.pathname).toBe('/');
  });

  it('„Nový prototyp“ přejde na formulář nového prototypu', async () => {
    const { user, router } = renderApp('/');

    await user.click(await within(main()).findByRole('link', { name: 'Nový prototyp' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/prototypy/novy'));
  });
});

describe('prázdný stav', () => {
  it('bez prototypů ukáže jednu větu a akci „Nový prototyp“, žádnou tabulku', async () => {
    listReturns([]);
    renderApp('/');

    expect(await within(main()).findByText('Zatím není nasazený žádný prototyp.')).toBeInTheDocument();
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    expect(within(main()).getByRole('link', { name: 'Nový prototyp' })).toHaveAttribute(
      'href',
      '/prototypy/novy',
    );
  });
});

describe('načítání a chyba API', () => {
  it('během načítání ukáže stav a pak tabulku', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get('/api/prototypes', async () => {
        await pending;
        return HttpResponse.json(prototypes);
      }),
    );
    renderApp('/');

    expect(await within(main()).findByRole('status')).toHaveTextContent('Načítání…');
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    expect(within(main()).queryByText('Zatím není nasazený žádný prototyp.')).not.toBeInTheDocument();

    release();

    expect(await findTable()).toBeInTheDocument();
    expect(within(main()).queryByRole('status')).not.toBeInTheDocument();
  });

  it.each([
    [
      '500 s hláškou',
      () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 }),
      'Databáze neodpovídá.',
    ],
    ['500 bez těla', () => new HttpResponse(null, { status: 500 }), 'Požadavek selhal (HTTP 500).'],
    ['výpadek sítě', () => HttpResponse.error(), 'Server je nedostupný.'],
  ])('chyba (%s) ukáže hlášku místo tabulky', async (_case, resolver, detail) => {
    server.use(http.get('/api/prototypes', resolver));
    renderApp('/');

    expect(await within(main()).findByRole('alert')).toHaveTextContent(
      `Seznam prototypů se nepodařilo načíst. ${detail}`,
    );
    expect(within(main()).queryByRole('table')).not.toBeInTheDocument();
    expect(within(main()).queryByText('Zatím není nasazený žádný prototyp.')).not.toBeInTheDocument();
  });

  it('chyba opakovaného načtení nechá tabulku a řekne, že se seznam nepodařilo obnovit', async () => {
    const { queryClient } = renderApp('/');
    await findTable();

    server.use(http.get('/api/prototypes', () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 })));
    await act(() => queryClient.refetchQueries({ queryKey: ['prototypes'] }));

    const alert = await within(main()).findByRole('alert');
    expect(alert).toHaveTextContent(/nepodařilo obnovit/);
    expect(alert).toHaveTextContent('Databáze neodpovídá.');
    expect(within(main()).getByRole('table')).toBeInTheDocument();
  });
});
