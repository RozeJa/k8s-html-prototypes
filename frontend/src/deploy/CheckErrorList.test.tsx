import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { AppProviders } from '../AppProviders';
import type { CheckError } from '../api/types';
import { CheckErrorList } from './CheckErrorList';

const error: CheckError = { rule: 'K5', file: '.env', message: 'Soubor .env do prototypu nepatří.' };

describe('nadpis chyb kontroly', () => {
  it.each([
    [1, '1 chyba'],
    [2, '2 chyby'],
    [4, '4 chyby'],
    [5, '5 chyb'],
    [22, '22 chyb'],
    [151, '151 chyb'],
  ])('total %i -> „%s“', (total, text) => {
    render(
      <AppProviders queryClient={new QueryClient()}>
        <CheckErrorList errors={[error]} total={total} />
      </AppProviders>,
    );

    expect(screen.getByRole('heading', { name: `Kontrola neprošla: ${text}` })).toBeInTheDocument();
  });
});

describe('nadpis chyb kontroly s tisíci', () => {
  it.each([
    [1000, '1\u00A0000 chyb'],
    [19_999, '19\u00A0999 chyb'],
  ])('total %i dělí tisíce nezlomitelnou mezerou jako souhrn z backendu', (total, text) => {
    render(
      <AppProviders queryClient={new QueryClient()}>
        <CheckErrorList errors={[error, error]} total={total} />
      </AppProviders>,
    );

    // Přístupné jméno i `toHaveTextContent` mění U+00A0 na mezeru, proto surový text.
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`Kontrola neprošla: ${text}`);
  });
});
