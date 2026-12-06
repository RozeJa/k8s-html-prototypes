import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp } from './test/render';

describe('routy', () => {
  it.each([
    ['/', 'Prototypy'],
    ['/prototypy/novy', 'Nový prototyp'],
    ['/prototypy/p-demo-klient', 'demo-klient'],
    ['/prototypy/p-demo-klient/nova-verze', 'Nová verze'],
    ['/historie', 'Historie nasazení'],
  ])('%s má nadpis %s', async (path, heading) => {
    renderApp(path);

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });

  it('každá stránka je v rozvržení s lištou', async () => {
    renderApp('/prototypy/novy');

    expect(await screen.findByRole('banner')).toBeInTheDocument();
  });
});

describe('neexistující stránka', () => {
  it.each(['/neexistuje', '/prototypy/a/b'])('%s ukáže českou hlášku v rozvržení s lištou', async (path) => {
    renderApp(path);

    expect(await screen.findByRole('heading', { level: 1, name: 'Stránka neexistuje' })).toBeInTheDocument();
    expect(screen.getByText(path)).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('nabízí odkaz zpět na seznam prototypů', async () => {
    const { user } = renderApp('/neexistuje');

    await user.click(await screen.findByRole('link', { name: 'Zpět na seznam prototypů' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Prototypy' })).toBeInTheDocument();
  });
});

describe('chyba při vykreslení stránky', () => {
  function Broken(): never {
    throw new Error('Nečekaná hodnota');
  }

  it('ukáže českou chybu v rozvržení s lištou a odkazem zpět', async () => {
    // React a React Router chybu logují, v testu je to šum.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderApp('/rozbita', { path: '/rozbita', element: <Broken /> });

    expect(await screen.findByRole('heading', { level: 1, name: 'Stránku nelze zobrazit' })).toBeInTheDocument();
    expect(screen.getByText('Nečekaná hodnota')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zpět na seznam prototypů' })).toHaveAttribute('href', '/');
  });
});
