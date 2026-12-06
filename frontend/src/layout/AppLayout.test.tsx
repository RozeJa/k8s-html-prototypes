import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../test/server';
import { renderApp } from '../test/render';
import { logoutUrl } from '../test/fixtures';
import { mockLocationAssign } from '../test/location';

const banner = () => screen.findByRole('banner');

describe('horní lišta', () => {
  it('ukazuje login přihlášeného uživatele z /api/me', async () => {
    renderApp('/');

    expect(await within(await banner()).findByText('jnovak')).toBeInTheDocument();
  });

  it('ukazuje název portálu a doménu prototypů z /api/config', async () => {
    renderApp('/');
    const bar = await banner();

    expect(within(bar).getByText('portál prototypů')).toBeInTheDocument();
    expect(await within(bar).findByText('*.proto.localhost')).toBeInTheDocument();
  });

  it('nabízí záložky Prototypy a Historie nasazení', async () => {
    renderApp('/');
    const bar = await banner();

    expect(within(bar).getByRole('link', { name: 'Prototypy' })).toHaveAttribute('href', '/');
    expect(within(bar).getByRole('link', { name: 'Historie nasazení' })).toHaveAttribute('href', '/historie');
  });

  it('označí aktivní záložku', async () => {
    renderApp('/historie');
    const bar = await banner();

    expect(within(bar).getByRole('link', { name: 'Historie nasazení' })).toHaveAttribute('aria-current');
    expect(within(bar).getByRole('link', { name: 'Prototypy' })).not.toHaveAttribute('aria-current');
  });

  it('záložka Prototypy je aktivní i na detailu prototypu', async () => {
    renderApp('/prototypy/p-demo-klient');
    const bar = await banner();

    expect(within(bar).getByRole('link', { name: 'Prototypy' })).toHaveAttribute('aria-current');
    expect(within(bar).getByRole('link', { name: 'Historie nasazení' })).not.toHaveAttribute('aria-current');
  });

  it('záložka přepne stránku', async () => {
    const { user } = renderApp('/');

    await user.click(within(await banner()).getByRole('link', { name: 'Historie nasazení' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Historie nasazení' })).toBeInTheDocument();
  });
});

describe('přihlášení', () => {
  it('bez session (401 z /api/me) přesměruje na /auth/login', async () => {
    const assign = mockLocationAssign();
    server.use(http.all('/api/*', () => HttpResponse.json({ message: 'Nepřihlášen' }, { status: 401 })));

    renderApp('/');

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login'));
    expect(screen.queryByText('jnovak')).not.toBeInTheDocument();
  });
});

describe('odhlášení', () => {
  it('zavolá POST /auth/logout a přejde na logoutUrl', async () => {
    const assign = mockLocationAssign();
    const portalHeaders: (string | null)[] = [];
    server.use(
      http.post('/auth/logout', ({ request }) => {
        portalHeaders.push(request.headers.get('X-Portal-Request'));
        return HttpResponse.json({ logoutUrl });
      }),
    );
    const { user } = renderApp('/');

    await user.click(await within(await banner()).findByRole('button', { name: 'Odhlásit' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith(logoutUrl));
    expect(portalHeaders).toEqual(['1']);
  });

  it('bez logoutUrl přejde na /auth/login', async () => {
    const assign = mockLocationAssign();
    server.use(http.post('/auth/logout', () => HttpResponse.json({ logoutUrl: null })));
    const { user } = renderApp('/');

    await user.click(await within(await banner()).findByRole('button', { name: 'Odhlásit' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login'));
  });

  it.each([
    ['500 s hláškou', () => HttpResponse.json({ message: 'Úložiště relací neodpovídá.' }, { status: 500 }), 'Úložiště relací neodpovídá.'],
    ['500 bez těla', () => new HttpResponse(null, { status: 500 }), 'Požadavek selhal (HTTP 500).'],
    ['výpadek sítě', () => HttpResponse.error(), 'Server je nedostupný.'],
  ])('selhání (%s) oznámí česky a nepřejde jinam', async (_case, resolver, detail) => {
    const assign = mockLocationAssign();
    server.use(http.post('/auth/logout', resolver));
    const { user } = renderApp('/');
    const bar = await banner();

    await user.click(await within(bar).findByRole('button', { name: 'Odhlásit' }));

    const alert = await within(bar).findByRole('alert');
    expect(alert).toHaveTextContent(`Odhlášení se nezdařilo. ${detail}`);
    expect(assign).not.toHaveBeenCalled();
    expect(within(bar).getByRole('button', { name: 'Odhlásit' })).toBeEnabled();
  });
});

describe('chyba načtení údajů lišty', () => {
  const serverError = () => HttpResponse.json({ message: 'Databáze neodpovídá.' }, { status: 500 });

  it('/api/me s chybou ukáže v liště stav místo loginu', async () => {
    server.use(http.get('/api/me', serverError));
    renderApp('/');
    const bar = await banner();

    const status = await within(bar).findByText('Uživatel nenačten');
    expect(status).toHaveAttribute('title', 'Databáze neodpovídá.');
    expect(within(bar).queryByText('jnovak')).not.toBeInTheDocument();
  });

  it('/api/config s chybou ukáže v liště stav místo domény', async () => {
    server.use(http.get('/api/config', serverError));
    renderApp('/');
    const bar = await banner();

    expect(await within(bar).findByText('Doména nenačtena')).toHaveAttribute('title', 'Databáze neodpovídá.');
    expect(await within(bar).findByText('jnovak')).toBeInTheDocument();
  });
});
