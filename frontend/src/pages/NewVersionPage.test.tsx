import { describe, expect, it } from 'vitest';
import { waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../test/server';
import { renderApp } from '../test/render';
import { captureFormData } from '../test/formData';
import { deferred } from '../test/deferred';
import { checkErrors, demoKlient, deployResults, zipFile } from '../test/fixtures';
import {
  DROP_TEXT,
  archiveInput,
  configWith,
  descriptionField,
  findCheckErrors,
  findProgress,
  main,
  preventExternalNavigation,
  submitButton,
} from '../test/uploadForm';

const PATH = '/prototypy/p-demo-klient/nova-verze';

const respondWith = (status: number, body: object) =>
  server.use(http.post('/api/prototypes/:id/versions', () => HttpResponse.json(body, { status })));

/** Formulář je připravený, až je načtený prototyp. */
const findForm = () => within(main()).findByRole('textbox', { name: 'Popis změny' });

async function submit(
  user: ReturnType<typeof renderApp>['user'],
  { description = 'Úprava formuláře', file = zipFile() } = {},
) {
  await findForm();
  await user.upload(archiveInput(), file);
  if (description) await user.type(descriptionField(), description);
  await user.click(submitButton());
}

preventExternalNavigation();

describe('formulář nové verze (FR-04, AK-11)', () => {
  it('nemá pole subdomény, subdoménu jen zobrazí', async () => {
    renderApp(PATH);
    await findForm();

    expect(within(main()).queryByRole('textbox', { name: /subdoména/i })).not.toBeInTheDocument();
    expect(within(main()).getAllByRole('textbox')).toEqual([descriptionField()]);
    expect(main()).toHaveTextContent('demo-klient.proto.localhost');
  });

  it('má výběr archivu a popis s počítadlem', async () => {
    const { user } = renderApp(PATH);
    await findForm();
    expect(within(main()).getByText(DROP_TEXT)).toBeInTheDocument();
    expect(within(main()).getByText('0 / 500')).toBeInTheDocument();

    await user.upload(archiveInput(), zipFile('v4.zip', 2048));

    expect(within(main()).getByText('v4.zip')).toBeInTheDocument();
    expect(within(main()).getByText('2 kB')).toBeInTheDocument();
  });

  it('popis o 501 znacích nejde zadat (AK-30)', async () => {
    const { user } = renderApp(PATH);
    await findForm();

    await user.click(descriptionField());
    await user.paste('a'.repeat(501));

    expect(descriptionField()).toHaveValue('a'.repeat(500));
  });

  it('„Nasadit“ je neaktivní, dokud chybí archiv', async () => {
    const { user } = renderApp(PATH);
    await findForm();
    expect(submitButton()).toBeDisabled();

    await user.upload(archiveInput(), zipFile());

    expect(submitButton()).toBeEnabled();
  });

  it('neexistující prototyp ukáže hlášku a žádný formulář', async () => {
    renderApp('/prototypy/p-neexistuje/nova-verze');

    expect(await within(main()).findByRole('alert')).toHaveTextContent('Prototyp neexistuje.');
    expect(within(main()).queryByRole('button', { name: 'Nasadit' })).not.toBeInTheDocument();
  });
});

describe('odeslání', () => {
  it('pošle na verze daného prototypu jen archiv a popis, bez subdomény', async () => {
    let seen: { id?: string; header?: string | null } = {};
    server.use(
      http.post('/api/prototypes/:id/versions', ({ params, request }) => {
        seen = { id: params.id as string, header: request.headers.get('X-Portal-Request') };
        return HttpResponse.json(deployResults.newVersionOk);
      }),
    );
    const capture = captureFormData();
    const { user } = renderApp(PATH);

    await submit(user, { description: 'Úprava formuláře', file: zipFile('v4.zip') });

    await waitFor(() => expect(seen.id).toBe('p-demo-klient'));
    expect(seen.header).toBe('1');
    const form = capture.last()!;
    expect((form.get('archive') as File).name).toBe('v4.zip');
    expect(form.get('description')).toBe('Úprava formuláře');
    expect(form.has('subdomain')).toBe(false);
    expect(form.has('simulate')).toBe(false);
  });

  it('během požadavku ukáže „Probíhá nasazení“', async () => {
    const response = deferred();
    server.use(
      http.post('/api/prototypes/:id/versions', async () => {
        await response.promise;
        return HttpResponse.json(deployResults.newVersionOk);
      }),
    );
    const { user } = renderApp(PATH);

    await submit(user);

    expect(await within(await findProgress()).findByText('Probíhá nasazení')).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    response.resolve();
    expect(await within(main()).findByRole('heading', { name: 'Nasazeno, verze 4' })).toBeInTheDocument();
  });
});

describe('výsledek', () => {
  it('USPECH ukáže „Nasazeno, verze 4“, odkaz na prototyp a odkaz na detail', async () => {
    const { user } = renderApp(PATH);

    await submit(user);

    const result = await findProgress();
    expect(await within(result).findByRole('heading', { name: 'Nasazeno, verze 4' })).toBeInTheDocument();
    expect(within(result).getByRole('link', { name: /demo-klient\.proto\.localhost/ })).toHaveAttribute(
      'href',
      'https://demo-klient.proto.localhost/',
    );
    expect(within(main()).getByRole('link', { name: 'Detail prototypu' })).toHaveAttribute(
      'href',
      '/prototypy/p-demo-klient',
    );
  });

  it('NEUSPECH ukáže chybu zápisu a kroky', async () => {
    respondWith(200, deployResults.newVersionWriteFailed);
    const { user } = renderApp(PATH);

    await submit(user);

    const result = await findProgress();
    expect(await within(result).findByRole('heading', { name: 'Nasazení se nezdařilo' })).toBeInTheDocument();
    expect(
      within(result).getByText('Archiv se nepodařilo uložit do úložiště. Aktuální zůstává verze 2.'),
    ).toBeInTheDocument();
    const steps = within(within(result).getByRole('list', { name: 'Kroky nasazení' })).getAllByRole('listitem');
    expect(steps).toHaveLength(4);
    expect(within(steps[1]).getByText('chyba')).toBeInTheDocument();
    expect(within(steps[1]).getByText('Úložiště odmítlo zápis.')).toBeInTheDocument();
  });

  it('USPECH s varováním varování ukáže', async () => {
    respondWith(200, deployResults.newVersionHistoryFailed);
    const { user } = renderApp(PATH);

    await submit(user);

    const result = await findProgress();
    expect(await within(result).findByRole('heading', { name: 'Nasazeno, verze 4' })).toBeInTheDocument();
    expect(within(result).getByText('Záznam v historii se nepodařilo zapsat.')).toBeInTheDocument();
  });
});

describe('chyby požadavku', () => {
  it('422 ukáže chyby, popis zůstane a výběr souboru se vyprázdní', async () => {
    respondWith(422, checkErrors);
    const { user } = renderApp(PATH);

    await submit(user, { description: 'Úprava formuláře', file: zipFile('v4.zip') });

    const list = await findCheckErrors();
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(descriptionField()).toHaveValue('Úprava formuláře');
    expect(within(main()).queryByText('v4.zip')).not.toBeInTheDocument();
    expect(archiveInput().value).toBe('');
  });

  it.each([
    [503, 'Kontrolu nelze dokončit, zkuste to znovu.'],
    [400, 'Simulace chyb je vypnutá.'],
  ])('%i ukáže hlášku z odpovědi', async (status, message) => {
    respondWith(status, { message });
    const { user } = renderApp(PATH);

    await submit(user);

    expect(await within(main()).findByRole('alert')).toHaveTextContent(message);
    expect(descriptionField()).toHaveValue('Úprava formuláře');
  });
});

describe('simulace chyby (demoFaults)', () => {
  it('bez demoFaults se volba neukáže', async () => {
    renderApp(PATH);
    await findForm();

    expect(within(main()).queryByRole('radiogroup', { name: 'Simulace chyby' })).not.toBeInTheDocument();
  });

  it.each([
    ['Nedostupnost', 'NEDOSTUPNOST'],
    ['Chyba zápisu', 'CHYBA_ZAPISU'],
  ])('s demoFaults se zvolená „%s“ odešle jako simulate=%s', async (label, value) => {
    configWith({ demoFaults: true });
    const capture = captureFormData();
    const { user } = renderApp(PATH);

    await user.click(await within(main()).findByRole('radio', { name: label }));
    await submit(user);

    await waitFor(() => expect(capture.sent).toHaveLength(1));
    expect(capture.last()!.get('simulate')).toBe(value);
  });
});

describe('obnovení dat po výsledku', () => {
  it.each([
    ['USPECH', deployResults.newVersionOk, 'Nasazeno, verze 4'],
    ['NEUSPECH', deployResults.newVersionWriteFailed, 'Nasazení se nezdařilo'],
  ])('po %s znovu načte prototyp, seznam i detail tak ukážou nový stav', async (_case, result, heading) => {
    let gets = 0;
    server.use(
      http.get('/api/prototypes/:id', () => {
        gets += 1;
        return HttpResponse.json(demoKlient);
      }),
    );
    respondWith(200, result);
    const { user } = renderApp(PATH);

    await submit(user);

    expect(await within(main()).findByRole('heading', { name: heading })).toBeInTheDocument();
    await waitFor(() => expect(gets).toBe(2));
  });
});
