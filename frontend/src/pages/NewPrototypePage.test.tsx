import { describe, expect, it } from 'vitest';
import { fireEvent, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { CheckFailedResponse } from '../api/types';
import { server } from '../test/server';
import { renderApp } from '../test/render';
import { captureFormData } from '../test/formData';
import { deferred } from '../test/deferred';
import { mockLocationAssign } from '../test/location';
import { checkErrors, deployResults, zipFile } from '../test/fixtures';
import {
  DROP_TEXT,
  MONO,
  archiveInput,
  configWith,
  descriptionField,
  findCheckErrors,
  findProgress,
  main,
  preventExternalNavigation,
  submitButton,
} from '../test/uploadForm';

const PATH = '/prototypy/novy';

const subdomainField = () => within(main()).findByRole('textbox', { name: 'Subdoména' });

const respondWith = (status: number, body: object) =>
  server.use(http.post('/api/prototypes', () => HttpResponse.json(body, { status })));

/** Vyplní formulář a odešle ho. */
async function submit(
  user: ReturnType<typeof renderApp>['user'],
  { subdomain = 'demo-novy', description = 'První verze', file = zipFile() } = {},
) {
  await user.type(await subdomainField(), subdomain);
  await user.upload(archiveInput(), file);
  if (description) await user.type(descriptionField(), description);
  await user.click(submitButton());
}

preventExternalNavigation();

describe('formulář nového prototypu (FR-03)', () => {
  it('má pole subdomény s pevnou příponou domény z /api/config', async () => {
    configWith({ domain: 'prototypy.firma.cz' });
    renderApp(PATH);

    expect(await subdomainField()).toHaveValue('');
    expect(await within(main()).findByText('.prototypy.firma.cz')).toBeInTheDocument();
    expect(getComputedStyle(within(main()).getByText('.prototypy.firma.cz')).fontFamily).toMatch(MONO);
  });

  it('výběr archivu nabízí jen .zip a po výběru ukáže název a velikost', async () => {
    const { user } = renderApp(PATH);
    await subdomainField();
    expect(within(main()).getByText(DROP_TEXT)).toBeInTheDocument();
    expect(archiveInput().getAttribute('accept')).toMatch(/\.zip/);

    await user.upload(archiveInput(), zipFile('demo.zip', 2048));

    expect(within(main()).getByText('demo.zip')).toBeInTheDocument();
    expect(within(main()).getByText('2 kB')).toBeInTheDocument();
    expect(getComputedStyle(within(main()).getByText('demo.zip')).fontFamily).toMatch(MONO);
  });

  it('archiv jde vybrat i přetažením', async () => {
    renderApp(PATH);
    await subdomainField();

    fireEvent.drop(within(main()).getByText(DROP_TEXT), {
      dataTransfer: { files: [zipFile('pretazeny.zip', 3 * 1024 * 1024)], types: ['Files'] },
    });

    expect(await within(main()).findByText('pretazeny.zip')).toBeInTheDocument();
    expect(within(main()).getByText('3 MB')).toBeInTheDocument();
  });

  it('popis má počítadlo znaků', async () => {
    const { user } = renderApp(PATH);
    await subdomainField();
    expect(within(main()).getByText('0 / 500')).toBeInTheDocument();

    await user.type(descriptionField(), 'Nový ceník');

    expect(within(main()).getByText('10 / 500')).toBeInTheDocument();
  });

  it('popis o 501 znacích nejde zadat (AK-30)', async () => {
    const { user } = renderApp(PATH);
    await subdomainField();

    await user.click(descriptionField());
    await user.paste('a'.repeat(501));

    expect(descriptionField()).toHaveValue('a'.repeat(500));
    expect(within(main()).getByText('500 / 500')).toBeInTheDocument();

    await user.type(descriptionField(), 'b');
    expect(descriptionField()).toHaveValue('a'.repeat(500));
  });

  it('„Nasadit“ je neaktivní, dokud chybí subdoména nebo archiv', async () => {
    const { user } = renderApp(PATH);
    await user.type(await subdomainField(), 'demo-novy');
    expect(submitButton()).toBeDisabled();

    await user.clear(await subdomainField());
    await user.upload(archiveInput(), zipFile());
    expect(submitButton()).toBeDisabled();

    await user.type(await subdomainField(), 'demo-novy');
    expect(submitButton()).toBeEnabled();
  });
});

describe('odeslání', () => {
  it('pošle subdoménu, archiv a popis přes XMLHttpRequest s hlavičkou X-Portal-Request', async () => {
    let header: string | null = null;
    server.use(
      http.post('/api/prototypes', ({ request }) => {
        header = request.headers.get('X-Portal-Request');
        return HttpResponse.json(deployResults.newPrototypeOk);
      }),
    );
    const capture = captureFormData();
    const { user } = renderApp(PATH);

    await submit(user, { subdomain: 'demo-novy', description: 'První verze', file: zipFile('demo.zip') });

    await waitFor(() => expect(capture.sent).toHaveLength(1));
    const form = capture.last()!;
    expect(form.get('subdomain')).toBe('demo-novy');
    expect((form.get('archive') as File).name).toBe('demo.zip');
    expect(form.get('description')).toBe('První verze');
    expect(form.has('simulate')).toBe(false);
    expect(XMLHttpRequest.prototype.send).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(header).toBe('1'));
  });

  it('prázdný popis neposílá', async () => {
    const capture = captureFormData();
    const { user } = renderApp(PATH);

    await submit(user, { description: '' });

    await waitFor(() => expect(capture.sent).toHaveLength(1));
    expect(capture.last()!.has('description')).toBe(false);
  });

  it('subdoménu posílá tak, jak ji uživatel zadal, kontrolu dělá backend', async () => {
    const capture = captureFormData();
    const { user } = renderApp(PATH);

    await submit(user, { subdomain: 'Demo_Klient' });

    await waitFor(() => expect(capture.last()?.get('subdomain')).toBe('Demo_Klient'));
  });

  it('během požadavku ukáže „Probíhá nasazení“ a znovu odeslat nejde', async () => {
    const response = deferred();
    server.use(
      http.post('/api/prototypes', async () => {
        await response.promise;
        return HttpResponse.json(deployResults.newPrototypeOk);
      }),
    );
    const { user } = renderApp(PATH);

    await submit(user);

    expect(await within(main()).findByText('Probíhá nasazení')).toBeInTheDocument();
    expect(within(await findProgress()).getByRole('progressbar')).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();

    response.resolve();
    expect(await within(main()).findByRole('heading', { name: 'Nasazeno' })).toBeInTheDocument();
    expect(within(main()).queryByText('Probíhá nasazení')).not.toBeInTheDocument();
  });
});

describe('výsledek', () => {
  it('USPECH ukáže „Nasazeno“, odkaz na prototyp, kroky a odkaz na detail', async () => {
    const { user } = renderApp(PATH);

    await submit(user);

    const result = await findProgress();
    expect(await within(result).findByRole('heading', { name: 'Nasazeno' })).toBeInTheDocument();
    expect(within(result).getByRole('link', { name: /demo-novy\.proto\.localhost/ })).toHaveAttribute(
      'href',
      'https://demo-novy.proto.localhost/',
    );
    expect(within(result).getAllByRole('listitem')).toHaveLength(5);
    expect(within(main()).getByRole('link', { name: 'Detail prototypu' })).toHaveAttribute(
      'href',
      '/prototypy/p-demo-novy',
    );
  });

  it('po USPECH formulář zmizí, aby se prototyp neodeslal znovu', async () => {
    const { user } = renderApp(PATH);

    await submit(user);

    await within(main()).findByRole('heading', { name: 'Nasazeno' });
    expect(within(main()).queryByRole('button', { name: 'Nasadit' })).not.toBeInTheDocument();
    expect(within(main()).queryByRole('textbox', { name: 'Subdoména' })).not.toBeInTheDocument();
  });

  it('NEUSPECH ukáže chybu a kroky, formulář zůstane vyplněný k novému pokusu', async () => {
    respondWith(200, deployResults.newPrototypeUnavailable);
    const { user } = renderApp(PATH);

    await submit(user, { subdomain: 'demo-novy', description: 'První verze' });

    const result = await findProgress();
    expect(await within(result).findByRole('heading', { name: 'Nasazení se nezdařilo' })).toBeInTheDocument();
    expect(within(result).getByText('Prototyp na subdoméně neodpověděl (HTTP 500).')).toBeInTheDocument();
    expect(within(result).getByText('chyba')).toBeInTheDocument();
    expect(within(main()).queryByRole('link', { name: 'Detail prototypu' })).not.toBeInTheDocument();
    expect(await subdomainField()).toHaveValue('demo-novy');
    expect(descriptionField()).toHaveValue('První verze');
    expect(submitButton()).toBeInTheDocument();
  });
});

describe('kontrola neprošla (422, FR-07)', () => {
  it('ukáže počet a všechny chyby s kódem pravidla, souborem a hláškou', async () => {
    respondWith(422, checkErrors);
    const { user } = renderApp(PATH);

    await submit(user);

    const list = await findCheckErrors();
    expect(within(main()).getByText(/4 chyby/)).toBeInTheDocument();
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    checkErrors.errors.forEach((e, i) => {
      expect(within(items[i]).getByText(e.rule)).toBeInTheDocument();
      expect(within(items[i]).getByText(e.message)).toBeInTheDocument();
      if (e.file) expect(within(items[i]).getByText(e.file)).toBeInTheDocument();
    });
    expect(getComputedStyle(within(items[1]).getByText('K5')).fontFamily).toMatch(MONO);
    expect(getComputedStyle(within(items[1]).getByText('.env')).fontFamily).toMatch(MONO);
  });

  it('subdoména a popis zůstanou, výběr souboru se vyprázdní (AK-03)', async () => {
    const s1: CheckFailedResponse = {
      errors: [{ rule: 'S1', file: null, message: 'Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.' }],
    };
    respondWith(422, s1);
    const { user } = renderApp(PATH);

    await submit(user, { subdomain: 'Demo_Klient', description: 'Úprava formuláře', file: zipFile('demo.zip') });

    await findCheckErrors();
    expect(within(main()).getByText(/1 chyba/)).toBeInTheDocument();
    expect(await subdomainField()).toHaveValue('Demo_Klient');
    expect(descriptionField()).toHaveValue('Úprava formuláře');
    expect(within(main()).queryByText('demo.zip')).not.toBeInTheDocument();
    expect(within(main()).getByText(DROP_TEXT)).toBeInTheDocument();
    expect(archiveInput().value).toBe('');
    expect(submitButton()).toBeDisabled();
  });

  it('neukáže průběh ani výsledek nasazení', async () => {
    respondWith(422, checkErrors);
    const { user } = renderApp(PATH);

    await submit(user);

    await findCheckErrors();
    expect(within(main()).queryByText('Probíhá nasazení')).not.toBeInTheDocument();
    expect(within(main()).queryByRole('heading', { name: /^Nasazen/ })).not.toBeInTheDocument();
  });

  it('po výběru opraveného archivu a novém odeslání chyby zmizí', async () => {
    respondWith(422, checkErrors);
    const { user } = renderApp(PATH);
    await submit(user);
    await findCheckErrors();

    server.resetHandlers();
    await user.upload(archiveInput(), zipFile('opraveny.zip'));
    await user.click(submitButton());

    expect(await within(main()).findByRole('heading', { name: 'Nasazeno' })).toBeInTheDocument();
    expect(within(main()).queryByRole('list', { name: 'Chyby kontroly' })).not.toBeInTheDocument();
  });
});

describe('další chyby požadavku', () => {
  it.each([
    [503, 'Kontrolu nelze dokončit, zkuste to znovu.'],
    [400, 'Popis změny smí mít nejvýš 500 znaků.'],
  ])('%i ukáže hlášku z odpovědi a nechá formulář vyplněný', async (status, message) => {
    respondWith(status, { message });
    const { user } = renderApp(PATH);

    await submit(user, { subdomain: 'demo-novy', description: 'První verze', file: zipFile('demo.zip') });

    expect(await within(main()).findByRole('alert')).toHaveTextContent(message);
    expect(await subdomainField()).toHaveValue('demo-novy');
    expect(descriptionField()).toHaveValue('První verze');
    expect(within(main()).getByText('demo.zip')).toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
    expect(within(main()).queryByText('Probíhá nasazení')).not.toBeInTheDocument();
  });

  it('výpadek spojení ukáže „Server je nedostupný.“', async () => {
    server.use(http.post('/api/prototypes', () => HttpResponse.error()));
    const { user } = renderApp(PATH);

    await submit(user);

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Server je nedostupný.');
  });

  it('401 přesměruje na přihlášení', async () => {
    const assign = mockLocationAssign();
    respondWith(401, { message: 'Nepřihlášen' });
    const { user } = renderApp(PATH);

    await submit(user);

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login'));
  });
});

describe('simulace chyby (demoFaults)', () => {
  it('bez demoFaults se volba neukáže', async () => {
    renderApp(PATH);
    await subdomainField();

    expect(within(main()).queryByRole('radiogroup', { name: 'Simulace chyby' })).not.toBeInTheDocument();
    expect(within(main()).queryByText(/simulace/i)).not.toBeInTheDocument();
  });

  it('s demoFaults nabídne žádnou, nedostupnost a chybu zápisu, výchozí je žádná', async () => {
    configWith({ demoFaults: true });
    renderApp(PATH);

    const group = await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    ['Žádná', 'Nedostupnost', 'Chyba zápisu'].forEach((name, i) =>
      expect(radios[i]).toBe(within(group).getByRole('radio', { name })),
    );
    expect(within(group).getByRole('radio', { name: 'Žádná' })).toBeChecked();
  });

  it.each([
    ['Nedostupnost', 'NEDOSTUPNOST'],
    ['Chyba zápisu', 'CHYBA_ZAPISU'],
  ])('zvolená „%s“ se odešle jako simulate=%s', async (label, value) => {
    configWith({ demoFaults: true });
    const capture = captureFormData();
    const { user } = renderApp(PATH);

    await user.click(await within(main()).findByRole('radio', { name: label }));
    await submit(user);

    await waitFor(() => expect(capture.sent).toHaveLength(1));
    expect(capture.last()!.get('simulate')).toBe(value);
  });

  it('„Žádná“ simulate neposílá', async () => {
    configWith({ demoFaults: true });
    const capture = captureFormData();
    const { user } = renderApp(PATH);
    await within(main()).findByRole('radiogroup', { name: 'Simulace chyby' });

    await submit(user);

    await waitFor(() => expect(capture.sent).toHaveLength(1));
    expect(capture.last()!.has('simulate')).toBe(false);
  });
});
