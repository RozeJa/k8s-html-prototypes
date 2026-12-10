// Dotazy na formulář nahrání archivu, sdílené testy nového prototypu a nové verze.
import { afterEach, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Config } from '../api/types';
import { config } from './fixtures';
import { server } from './server';

export const DROP_TEXT = 'Přetáhněte .zip nebo vyberte soubor';
export const MONO = /^"?JetBrains Mono"?/;

export const main = () => screen.getByRole('main');
export const descriptionField = () => within(main()).getByRole('textbox', { name: 'Popis změny' });
export const archiveInput = () => within(main()).getByLabelText('Archiv') as HTMLInputElement;
export const submitButton = () => within(main()).getByRole('button', { name: 'Nasadit' });
export const findProgress = () =>
  within(main()).findByRole('region', { name: 'Průběh a výsledek nasazení' });
export const findCheckErrors = () => within(main()).findByRole('list', { name: 'Chyby kontroly' });

/** Odkazy do nového panelu míří na jiný origin, jsdom navigaci neumí a hlásil by chybu. */
export function preventExternalNavigation() {
  const prevent = (event: Event) => {
    if (event.target instanceof Element && event.target.closest('a[target="_blank"]'))
      event.preventDefault();
  };
  beforeEach(() => window.addEventListener('click', prevent, true));
  afterEach(() => window.removeEventListener('click', prevent, true));
}

export const configWith = (patch: Partial<Config>) =>
  server.use(http.get('/api/config', () => HttpResponse.json({ ...config, ...patch })));
