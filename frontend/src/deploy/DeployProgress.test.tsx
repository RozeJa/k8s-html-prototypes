import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { AppProviders } from '../AppProviders';
import type { DeployResult } from '../api/types';
import { deployResults } from '../test/fixtures';
import { DeployProgress, type DeployProgressProps } from './DeployProgress';

const ok = 'rgb(23, 112, 63)';
const error = 'rgb(194, 38, 27)';
const mono = /^"?JetBrains Mono"?/;

function renderProgress(props: DeployProgressProps = {}) {
  const view = render(
    <AppProviders queryClient={new QueryClient()}>
      <DeployProgress {...props} />
    </AppProviders>,
  );
  const rerender = (next: DeployProgressProps) =>
    view.rerender(
      <AppProviders queryClient={new QueryClient()}>
        <DeployProgress {...next} />
      </AppProviders>,
    );
  return { ...view, rerender };
}

const region = () => screen.getByRole('region', { name: 'Průběh a výsledek nasazení' });
const stepList = () => within(region()).getByRole('list', { name: 'Kroky nasazení' });
const steps = () => within(stepList()).getAllByRole('listitem');

afterEach(() => {
  vi.useRealTimers();
});

describe('průběh nasazení', () => {
  it('bez výsledku ukáže „Probíhá nasazení“ a linku průběhu', () => {
    renderProgress();

    expect(within(region()).getByText('Probíhá nasazení')).toBeInTheDocument();
    expect(within(region()).getByRole('progressbar')).toBeInTheDocument();
    expect(within(region()).queryByRole('list', { name: 'Kroky nasazení' })).not.toBeInTheDocument();
  });

  it('ukáže čas od začátku jako m:ss', () => {
    vi.useFakeTimers();
    renderProgress({ upload: { loaded: 0, total: 2048 } });

    expect(within(region()).getByText('0:00')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(3_000));
    expect(within(region()).getByText('0:03')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(62_000));
    expect(within(region()).getByText('1:05')).toBeInTheDocument();
  });

  it('po příchodu výsledku průběh zmizí a ukáže se výsledek', () => {
    const { rerender } = renderProgress();

    rerender({ result: deployResults.newPrototypeOk });

    expect(within(region()).queryByText('Probíhá nasazení')).not.toBeInTheDocument();
    expect(within(region()).queryByRole('progressbar')).not.toBeInTheDocument();
    expect(within(region()).getByRole('heading', { name: 'Nasazeno' })).toBeInTheDocument();
  });
});

describe('výsledek USPECH', () => {
  it.each<[string, DeployResult, string]>([
    ['nový prototyp', deployResults.newPrototypeOk, 'Nasazeno'],
    ['nová verze', deployResults.newVersionOk, 'Nasazeno, verze 4'],
    ['návrat na verzi (F04)', deployResults.rollbackOk, 'Aktuální je verze 1'],
  ])('%s ukáže výsledek jednou větou', (_, result, sentence) => {
    renderProgress({ result });

    expect(within(region()).getByRole('heading', { name: sentence })).toBeInTheDocument();
  });

  it('ukáže odkaz na prototyp, který se otevře v novém panelu', () => {
    renderProgress({ result: deployResults.newPrototypeOk });

    const link = within(region()).getByRole('link', { name: /demo-novy\.proto\.localhost/ });
    expect(link).toHaveAttribute('href', 'https://demo-novy.proto.localhost/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toMatch(/\bnoopener\b/);
  });

  it('ukáže log kroků číslovaný 01, 02… se stavem ok a detailem', () => {
    renderProgress({ result: deployResults.newPrototypeOk });

    const items = steps();
    expect(items).toHaveLength(5);
    deployResults.newPrototypeOk.steps.forEach((step, i) => {
      expect(within(items[i]).getByText(String(i + 1).padStart(2, '0'))).toBeInTheDocument();
      expect(within(items[i]).getByText(step.name)).toBeInTheDocument();
      expect(within(items[i]).getByText('ok')).toBeInTheDocument();
    });
    expect(within(items[1]).getByText('Verze 1, 3 soubory')).toBeInTheDocument();
    expect(within(items[2]).getByText('HTTP 200')).toBeInTheDocument();
  });

  it('ukáže varování, výsledek zůstane úspěšný', () => {
    renderProgress({ result: deployResults.newVersionHistoryFailed });

    expect(within(region()).getByRole('heading', { name: 'Nasazeno, verze 4' })).toBeInTheDocument();
    expect(within(region()).getByText('Záznam v historii se nepodařilo zapsat.')).toBeInTheDocument();
    expect(within(steps()[3]).getByText('chyba')).toBeInTheDocument();
  });
});

describe('výsledek NEUSPECH', () => {
  it.each<[string, DeployResult, string]>([
    ['nový prototyp', deployResults.newPrototypeUnavailable, 'Nasazení se nezdařilo'],
    ['nová verze', deployResults.newVersionWriteFailed, 'Nasazení se nezdařilo'],
    ['návrat na verzi (F04)', deployResults.rollbackUnavailable, 'Návrat na verzi 1 se nezdařil'],
    ['smazání (F04)', deployResults.deleteFailed, 'Smazání se nezdařilo'],
  ])('%s ukáže větu o neúspěchu a hlášku z backendu', (_, result, sentence) => {
    renderProgress({ result });

    expect(within(region()).getByRole('heading', { name: sentence })).toBeInTheDocument();
    expect(within(region()).getByText(result.error!)).toBeInTheDocument();
    expect(within(region()).queryByRole('heading', { name: /^Nasazeno/ })).not.toBeInTheDocument();
  });

  it('ukáže kroky včetně toho, který selhal, s detailem', () => {
    renderProgress({ result: deployResults.newPrototypeUnavailable });

    const items = steps();
    expect(items).toHaveLength(5);
    expect(within(items[2]).getByText('Otestovat dostupnost na subdoméně')).toBeInTheDocument();
    expect(within(items[2]).getByText('chyba')).toBeInTheDocument();
    expect(within(items[2]).getByText('HTTP 500')).toBeInTheDocument();
    expect(within(items[3]).getByText('Obnovit předchozí stav a zapsat chybu do historie')).toBeInTheDocument();
    expect(within(items[3]).getByText('ok')).toBeInTheDocument();
  });

  it('bez adresy (prototyp se nezaložil) neukáže odkaz', () => {
    renderProgress({ result: deployResults.newPrototypeUnavailable });

    expect(within(region()).queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('nadpis výsledku podle akce (QE postřeh 10)', () => {
  it.each<[string, string, DeployResult]>([
    ['nový prototyp', 'Výsledek nasazení', deployResults.newPrototypeOk],
    ['nová verze', 'Výsledek nasazení', deployResults.newVersionWriteFailed],
    ['návrat na verzi', 'Výsledek návratu na verzi', deployResults.rollbackUnavailable],
    ['smazání', 'Výsledek smazání', deployResults.deleteFailed],
  ])('%s má nadpis „%s“', (_, title, result) => {
    renderProgress({ result });

    expect(within(region()).getByText(title)).toBeInTheDocument();
    for (const other of ['Výsledek nasazení', 'Výsledek návratu na verzi', 'Výsledek smazání'])
      if (other !== title) expect(within(region()).queryByText(other)).not.toBeInTheDocument();
  });
});

describe('vzhled logu podle docs/design.md', () => {
  it('kroky jsou v JetBrains Mono, stav ok zeleně a chyba červeně', () => {
    renderProgress({ result: deployResults.newPrototypeUnavailable });

    const items = steps();
    expect(getComputedStyle(within(items[0]).getByText('Zkontrolovat archiv a subdoménu')).fontFamily).toMatch(mono);
    expect(getComputedStyle(within(items[0]).getByText('01')).fontFamily).toMatch(mono);
    expect(getComputedStyle(within(items[0]).getByText('ok')).color).toBe(ok);
    expect(getComputedStyle(within(items[2]).getByText('chyba')).color).toBe(error);
  });
});

describe('odesílání archivu podle prop upload', () => {
  it('během odesílání je linka určitá podle bajtů a ukáže „odesláno X z Y“', () => {
    renderProgress({ upload: { loaded: 1024, total: 4096 } });

    expect(within(region()).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(within(region()).getByText('odesláno 1 kB z 4 kB')).toBeInTheDocument();
  });

  it('linka a text se posouvají s odeslanými bajty', () => {
    const { rerender } = renderProgress({ upload: { loaded: 1024, total: 4096 } });

    rerender({ upload: { loaded: 3072, total: 4096 } });

    expect(within(region()).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
    expect(within(region()).getByText('odesláno 3 kB z 4 kB')).toBeInTheDocument();
  });

  it('po odeslání posledního bajtu přejde na neurčitou linku a „čeká se na výsledek“', () => {
    const { rerender } = renderProgress({ upload: { loaded: 1024, total: 4096 } });

    rerender({ upload: { loaded: 4096, total: 4096 } });

    expect(within(region()).getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(within(region()).getByText('odesláno 4 kB, čeká se na výsledek')).toBeInTheDocument();
    expect(within(region()).queryByText(/ z 4 kB/)).not.toBeInTheDocument();
  });

  it('bez upload je linka neurčitá a údaj o odeslání chybí', () => {
    renderProgress();

    expect(within(region()).getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(within(region()).queryByText(/^odesláno/)).not.toBeInTheDocument();
  });
});

describe('délka nasazení po výsledku', () => {
  // Prohlížeč intervaly na pozadí zpomaluje, délka se nesmí brát z posledního tiku časovače.
  it('ukáže skutečnou délku, i když časovač od začátku netikal', () => {
    vi.useFakeTimers();
    const { rerender } = renderProgress();

    vi.setSystemTime(Date.now() + 5_000);
    rerender({ result: deployResults.newPrototypeOk });

    expect(within(region()).getByText('0:05')).toBeInTheDocument();
  });

  it('po výsledku čas dál neběží', () => {
    vi.useFakeTimers();
    const { rerender } = renderProgress();
    act(() => vi.advanceTimersByTime(2_000));

    rerender({ result: deployResults.newPrototypeOk });
    act(() => vi.advanceTimersByTime(10_000));

    expect(within(region()).getByText('0:02')).toBeInTheDocument();
  });
});
