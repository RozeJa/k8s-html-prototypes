import type { Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { Outcome, PrototypeDetail, PrototypeListItem } from '../src/api/api.types';
import type { AppConfig } from '../src/config/config';
import { APP_CONFIG } from '../src/config/config.module';
import { buildZip, listKeys, testPrisma, type TestUser } from './harness';
import {
  deployResult,
  expectSteps,
  historyOf,
  hostOf,
  snapshot,
  startDeployApp,
  startHttpStub,
  STEP,
  uploadVersion,
  urlOf,
  userWithMailbox,
  type DeployApp,
  type HttpStub,
} from './harness/deploy';
import { deleteMessagesTo, messagesTo, waitForMessage } from './harness/mailpit';
import { rawRequest, seedPrototype } from './harness/prototypes';
import {
  deployVersions,
  expectCzechSentence,
  expectUserMessage,
  ROLLBACK_FLOW,
  SET_STEP,
  setCurrentVersion,
  type VersionUpload,
} from './harness/rollback';

const V1 = '<!doctype html><title>Demo klient</title><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><title>Demo klient</title><h1>Verze 2</h1>\n';
const V3 = '<!doctype html><title>Demo klient</title><h1>Verze 3</h1>\n';
const V1_CSS = 'body { color: #111; }\n';
const V2_JS = 'console.log(2);\n';
const V3_JS = 'console.log(3);\n';

// Files differ between versions, so serving shows which version is current.
const VERSIONS: VersionUpload[] = [
  {
    archive: buildZip({ 'index.html': V1, 'v1.css': V1_CSS }),
    description: 'Úvodní verze pro klienta',
  },
  {
    archive: buildZip({ 'index.html': V2, 'app.js': V2_JS }),
    description: 'Úprava formuláře',
  },
  {
    archive: buildZip({ 'index.html': V3, 'app.js': V3_JS, 'novinka.js': 'export {};\n' }),
    description: 'Nový košík',
  },
];
const INDEX = { 1: V1, 2: V2, 3: V3 } as Record<number, string>;

const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function expectNoEmail(to: string): Promise<void> {
  // The request waits for SMTP, Mailpit stores the message a moment later.
  await sleep(300);
  expect(await messagesTo(to)).toEqual([]);
}

describe('B08: POST /api/prototypes/:id/current-version (UC-03, SVC-03, SVC-05 až SVC-09)', () => {
  let d: DeployApp;
  let gateway: HttpStub;
  let config: AppConfig;
  /** Makes the rollback, not the one who uploaded the versions (Slack and history name him). */
  let user: TestUser;
  let agent: TestAgent;
  let id: string;
  let keysV1toV3: string[];

  beforeAll(async () => {
    d = await startDeployApp();
    // Stands in for the public address (Gateway) the availability check goes through in production.
    gateway = await startHttpStub();
    config = d.t.app.get<AppConfig>(APP_CONFIG);
  });

  afterAll(async () => {
    await d.close();
    await gateway.close();
  });

  // AK-14 and AK-22 starting point: versions 1 to 3 uploaded by jnovak, version 3 current.
  beforeEach(async () => {
    user = userWithMailbox('b08', 'pdvorak', 'Petra Dvořáková');
    agent = await d.t.loginAs(user);
    d.slack.respondWith(200);
    id = await deployVersions(await d.t.loginAs('jnovak'), 'demo-klient', VERSIONS);
    keysV1toV3 = (await listKeys()).sort();
    d.slack.requests.length = 0;
    gateway.requests.length = 0;
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    config.availabilityCheckBaseUrl = d.t.url;
    await testPrisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS b08_fail_history ON "HistoryEntry"');
    await testPrisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS b08_fail_history()');
    await deleteMessagesTo(user.email);
  });

  const served = (path = '/') => rawRequest(d.t.url, hostOf('demo-klient'), path);

  /** A return that has to get through, as a step before what the test checks. */
  async function rollbackTo(versionNumber: number, outcome: Outcome = 'USPECH', simulate?: string) {
    const res = await setCurrentVersion(agent, id, { versionNumber, simulate });
    expect(res.status).toBe(200);
    expect(deployResult(res).outcome).toBe(outcome);
  }

  async function currentVersionNumber(): Promise<number | null> {
    const p = await testPrisma.prototype.findUniqueOrThrow({
      where: { id },
      include: { currentVersion: true },
    });
    return p.currentVersion?.number ?? null;
  }

  async function detail(): Promise<PrototypeDetail> {
    return (await agent.get(`/api/prototypes/${id}`).expect(200)).body as PrototypeDetail;
  }

  /** Only `number` is marked current in the detail, versions 3 to 1 all still listed. */
  async function expectDetailCurrent(number: number): Promise<void> {
    const body = await detail();
    expect(body.currentVersionNumber).toBe(number);
    expect(body.versions.map((v) => [v.number, v.current])).toEqual(
      [3, 2, 1].map((n) => [n, n === number]),
    );
  }

  /** UC-03 result and NFR-06: no version created or removed, no file copied or deleted. */
  async function expectVersionsKept(before: Awaited<ReturnType<typeof snapshot>>): Promise<void> {
    const after = await snapshot();
    expect(after.versions).toEqual(before.versions);
    expect(after.keys).toEqual(keysV1toV3);
    const prototype = await testPrisma.prototype.findUniqueOrThrow({ where: { id } });
    expect(prototype).toMatchObject({
      state: 'AKTIVNI',
      subdomain: 'demo-klient',
      lastVersionNumber: 3,
    });
  }

  /** Points the availability check at the gateway stub answering `body`. */
  function gatewayAnswers(body: string, status = 200): void {
    gateway.respondWith({ status, body });
    config.availabilityCheckBaseUrl = gateway.url;
  }

  describe('AK-01, FR-01: jen přihlášený uživatel a jen z portálu', () => {
    it('bez session vrátí 401 a nic se nezmění', async () => {
      const before = await snapshot();
      const res = await setCurrentVersion(d.t.portal(), id, { versionNumber: 1 });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'Nepřihlášen' });
      expect(await snapshot()).toEqual(before);
    });

    it('bez hlavičky X-Portal-Request vrátí 403 a nic se nezmění', async () => {
      const before = await snapshot();
      const res = await agent
        .post(`/api/prototypes/${id}/current-version`)
        .send({ versionNumber: 1 });
      expect(res.status).toBe(403);
      expect(await snapshot()).toEqual(before);
    });
  });

  describe('UC-03 hlavní scénář', () => {
    it('AK-14: aktuální je verze 3, nastaví se verze 1: 200 USPECH, NAVRAT_VERZE, verze 1 je aktuální', async () => {
      const res = await setCurrentVersion(agent, id, { versionNumber: 1 });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'USPECH',
        action: 'NAVRAT_VERZE',
        prototypeId: id,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: 1,
        currentVersionNumber: 1,
        error: null,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expect(await currentVersionNumber()).toBe(1);
    });

    it('BPMN: kroky Nastavit vybranou verzi, Otestovat dostupnost, Zapsat do historie, Odeslat do Slacku, všechny OK', async () => {
      const result = deployResult(await setCurrentVersion(agent, id, { versionNumber: 1 }));
      expectSteps(result, ROLLBACK_FLOW.success);
    });

    it('AK-14, FR-09: subdoména vrací obsah verze 1 a soubory jen z verze 3 už ne', async () => {
      await rollbackTo(1);

      const index = await served();
      expect(index.status).toBe(200);
      expect(index.text).toBe(V1);
      const css = await served('/v1.css');
      expect(css.status).toBe(200);
      expect(css.text).toBe(V1_CSS);
      expect((await served('/app.js')).status).toBe(404);
      expect((await served('/novinka.js')).status).toBe(404);
    });

    it('AK-14, FR-11, NFR-06: nová verze nevznikne, žádná nezanikne, soubory všech verzí zůstanou a nic se nekopíruje', async () => {
      const before = await snapshot();

      await rollbackTo(1);

      await expectVersionsKept(before);
    });

    it('AK-14, FR-16: v historii přibude NAVRAT_VERZE, verze 1, USPECH s uživatelem, který návrat provedl', async () => {
      await rollbackTo(1);

      const history = await historyOf(id);
      expect(history.map((e) => [e.action, e.versionNumber, e.outcome])).toEqual([
        ['NOVY_PROTOTYP', 1, 'USPECH'],
        ['NOVA_VERZE', 2, 'USPECH'],
        ['NOVA_VERZE', 3, 'USPECH'],
        ['NAVRAT_VERZE', 1, 'USPECH'],
      ]);
      expect(history[3]).toMatchObject({
        user: 'pdvorak',
        prototypeId: id,
        subdomain: 'demo-klient',
        error: null,
      });
    });

    it('AK-14 (3a), AK-21, review B05: GET detailu po návratu na verzi 1 má current jen u verze 1, verze 3 je dál v seznamu', async () => {
      await rollbackTo(1);

      await expectDetailCurrent(1);
      const body = await detail();
      expect(body.versions.map((v) => [v.number, v.uploadedBy, v.description])).toEqual([
        [3, 'jnovak', 'Nový košík'],
        [2, 'jnovak', 'Úprava formuláře'],
        [1, 'jnovak', 'Úvodní verze pro klienta'],
      ]);
      // Newest first, the return on top.
      expect(body.history).toHaveLength(4);
      expect(body.history[0]).toMatchObject({
        user: 'pdvorak',
        action: 'NAVRAT_VERZE',
        versionNumber: 1,
        outcome: 'USPECH',
        error: null,
      });
    });

    it('seznam prototypů ukazuje jako aktuální verzi 1', async () => {
      await rollbackTo(1);

      const list = (await agent.get('/api/prototypes').expect(200)).body as PrototypeListItem[];
      expect(list).toEqual([
        expect.objectContaining({
          id,
          currentVersion: expect.objectContaining({ number: 1, uploadedBy: 'jnovak' }) as unknown,
        }),
      ]);
    });

    it('AK-14, FR-18, SVC-09: do Slacku přijde jedna zpráva s odkazem, číslem vybrané verze 1, jejím popisem a autorem návratu', async () => {
      await rollbackTo(1);

      expect(d.slack.texts()).toHaveLength(1);
      const [text] = d.slack.texts();
      expect(text).toContain(urlOf('demo-klient'));
      expect(text).toMatch(/verze\W*1\b/i);
      expect(text).toContain('Úvodní verze pro klienta');
      expect(text).toContain('Petra Dvořáková');
      // Description of the selected version, not of the one replaced.
      expect(text).not.toContain('Nový košík');
    });

    it('FR-15: úspěšný návrat e-mail nepošle', async () => {
      await rollbackTo(1);
      await expectNoEmail(user.email);
    });

    it('návrat na prostřední verzi 2 a pak zpět na verzi 3: pokaždé se obslouží vybraná verze', async () => {
      const toV2 = deployResult(await setCurrentVersion(agent, id, { versionNumber: 2 }));
      expect(toV2).toMatchObject({ outcome: 'USPECH', versionNumber: 2, currentVersionNumber: 2 });
      expect((await served()).text).toBe(V2);
      expect((await served('/app.js')).text).toBe(V2_JS);
      await expectDetailCurrent(2);

      const toV3 = deployResult(await setCurrentVersion(agent, id, { versionNumber: 3 }));
      expect(toV3).toMatchObject({ outcome: 'USPECH', versionNumber: 3, currentVersionNumber: 3 });
      expect((await served()).text).toBe(V3);
      expect((await served('/app.js')).text).toBe(V3_JS);
      await expectDetailCurrent(3);

      expect((await historyOf(id)).slice(3).map((e) => [e.action, e.versionNumber])).toEqual([
        ['NAVRAT_VERZE', 2],
        ['NAVRAT_VERZE', 3],
      ]);
    });

    it('FR-08: po návratu dostane další nahraná verze číslo 4 a stane se aktuální', async () => {
      await rollbackTo(1);

      const res = await uploadVersion(agent, id, {
        archive: buildZip({ 'index.html': '<h1>Verze 4</h1>' }),
      });

      expect(deployResult(res)).toMatchObject({
        outcome: 'USPECH',
        versionNumber: 4,
        currentVersionNumber: 4,
      });
      await expect(served()).resolves.toMatchObject({ text: '<h1>Verze 4</h1>' });
    });
  });

  describe('SVC-05: test dostupnosti vybrané verze', () => {
    it('pošle GET / s hlavičkou Host <subdoména>.<doména> a projde při těle shodném s index.html verze 1', async () => {
      gatewayAnswers(V1);

      const result = deployResult(await setCurrentVersion(agent, id, { versionNumber: 1 }));

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, ROLLBACK_FLOW.success);
      expect(gateway.requests).toEqual([expect.objectContaining({ method: 'GET', path: '/' })]);
      expect(gateway.requests[0].headers.host).toBe(hostOf('demo-klient'));
    });

    it('tělo shodné s index.html dosavadní verze 3 (např. cache) je nedostupný a aktuální zůstane verze 3', async () => {
      gatewayAnswers(V3);

      const result = deployResult(await setCurrentVersion(agent, id, { versionNumber: 1 }));

      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        versionNumber: 1,
        currentVersionNumber: 3,
      });
      expectSteps(result, ROLLBACK_FLOW.unavailable);
      expectCzechSentence(result.error);
      expect(await currentVersionNumber()).toBe(3);
    });
  });

  describe('SVC-08, SVC-09: selhání historie a Slacku změnu nevrací', () => {
    it('Slack odpoví 500: návrat přesto skončí USPECH, krok Slacku je CHYBA a aktuální je verze 1', async () => {
      d.slack.respondWith(500);

      const result = deployResult(await setCurrentVersion(agent, id, { versionNumber: 1 }));

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, [...ROLLBACK_FLOW.success.slice(0, -1), [STEP.slack, 'CHYBA']]);
      expect(d.slack.requests).toHaveLength(1);
      expect(await currentVersionNumber()).toBe(1);
      expect((await served()).text).toBe(V1);
      expect((await historyOf(id)).at(-1)).toMatchObject({
        action: 'NAVRAT_VERZE',
        outcome: 'USPECH',
      });
    });

    it('SVC-08: zápis do historie selže, návrat zůstane, uživatel vidí varování a Slack se pošle i tak', async () => {
      // A real database refusing the insert, as when the history table is unavailable.
      await testPrisma.$executeRawUnsafe(`CREATE FUNCTION b08_fail_history() RETURNS trigger
        LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'b08: historie nedostupná'; END $$`);
      await testPrisma.$executeRawUnsafe(`CREATE TRIGGER b08_fail_history BEFORE INSERT ON "HistoryEntry"
        FOR EACH ROW EXECUTE FUNCTION b08_fail_history()`);

      const res = await setCurrentVersion(agent, id, { versionNumber: 1 });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result.outcome).toBe('USPECH');
      expect(result.warnings).toEqual(['Záznam v historii se nepodařilo zapsat.']);
      expectSteps(result, [
        [SET_STEP, 'OK'],
        [STEP.test, 'OK'],
        [STEP.history, 'CHYBA'],
        [STEP.slack, 'OK'],
      ]);
      expect(await currentVersionNumber()).toBe(1);
      expect(await historyOf(id)).toHaveLength(3);
      expect(d.slack.texts()).toHaveLength(1);
    });
  });

  describe('UC-03 4a, 5a: návrat se nepovedl, aktuální zůstává původní verze (FR-13 až FR-15, SVC-06, SVC-07)', () => {
    it('AK-22: test dostupnosti selže (obsluha vrací 500): 200 NEUSPECH, aktuální zůstává verze 3, žádná verze nezanikla', async () => {
      const before = await snapshot();

      const res = await setCurrentVersion(agent, id, {
        versionNumber: 1,
        simulate: 'NEDOSTUPNOST',
      });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'NEUSPECH',
        action: 'NAVRAT_VERZE',
        prototypeId: id,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: 1,
        currentVersionNumber: 3,
        error: expect.stringMatching(/HTTP 500/) as unknown,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectSteps(result, ROLLBACK_FLOW.unavailable);
      expectCzechSentence(result.error);

      expect(await currentVersionNumber()).toBe(3);
      expect((await served()).text).toBe(V3);
      await expectVersionsKept(before);
      await expectDetailCurrent(3);
    });

    it('AK-22: v historii je NAVRAT_VERZE, verze 1, NEUSPECH s popisem chyby', async () => {
      await rollbackTo(1, 'NEUSPECH', 'NEDOSTUPNOST');

      const history = await historyOf(id);
      expect(history).toHaveLength(4);
      expect(history[3]).toMatchObject({
        user: 'pdvorak',
        subdomain: 'demo-klient',
        action: 'NAVRAT_VERZE',
        versionNumber: 1,
        outcome: 'NEUSPECH',
        error: expect.stringMatching(/HTTP 500/) as unknown,
      });
    });

    it('AK-22, FR-15, SVC-07: autor návratu dostane e-mail se subdoménou, akcí, verzí 1 a popisem chyby, do Slacku nic', async () => {
      await rollbackTo(1, 'NEUSPECH', 'NEDOSTUPNOST');

      const mail = await waitForMessage(user.email);
      expect(mail.Subject).toContain('demo-klient');
      expect(mail.Text).toContain('Návrat na verzi');
      expect(mail.Text).toMatch(/verze\W*1\b/i);
      expect(mail.Text).toContain((await historyOf(id))[3].error!);
      expect(d.slack.requests).toEqual([]);
    });

    it('AK-22: simulace nedostupnosti platí jen po dobu požadavku, další návrat na verzi 1 projde', async () => {
      await rollbackTo(1, 'NEUSPECH', 'NEDOSTUPNOST');
      expect((await served()).status).toBe(200);

      const result = deployResult(await setCurrentVersion(agent, id, { versionNumber: 1 }));

      expect(result).toMatchObject({ outcome: 'USPECH', currentVersionNumber: 1 });
      expect((await served()).text).toBe(V1);
    });

    it('UC-03 4a, SVC-03: změna aktuální verze selže (CHYBA_ZAPISU): SVC-05 se nevolá, aktuální zůstává verze 3, NEUSPECH v historii, e-mail', async () => {
      gatewayAnswers(V1);
      const before = await snapshot();

      const res = await setCurrentVersion(agent, id, {
        versionNumber: 1,
        simulate: 'CHYBA_ZAPISU',
      });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'NAVRAT_VERZE',
        prototypeId: id,
        url: urlOf('demo-klient'),
        versionNumber: 1,
        currentVersionNumber: 3,
        warnings: [],
      });
      expectSteps(result, ROLLBACK_FLOW.writeFailed);
      expectCzechSentence(result.error);
      expect(gateway.requests).toEqual([]);

      expect(await currentVersionNumber()).toBe(3);
      expect((await served()).text).toBe(V3);
      await expectVersionsKept(before);
      await expectDetailCurrent(3);

      const history = await historyOf(id);
      expect(history).toHaveLength(4);
      expect(history[3]).toMatchObject({
        user: 'pdvorak',
        action: 'NAVRAT_VERZE',
        versionNumber: 1,
        outcome: 'NEUSPECH',
      });
      expectCzechSentence(history[3].error);
      expect((await waitForMessage(user.email)).Text).toContain(history[3].error!);
      expect(d.slack.requests).toEqual([]);
    });

    it('SVC-07: e-mail nejde odeslat (autor bez e-mailu), výsledek se nemění a krok e-mailu je CHYBA', async () => {
      const noMail = await d.t.loginAs({ login: 'pdvorak', name: 'Petra Dvořáková', email: '' });

      const result = deployResult(
        await setCurrentVersion(noMail, id, { versionNumber: 1, simulate: 'NEDOSTUPNOST' }),
      );

      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, [...ROLLBACK_FLOW.unavailable.slice(0, -1), [STEP.email, 'CHYBA']]);
      expect(await currentVersionNumber()).toBe(3);
      expect((await historyOf(id))[3]).toMatchObject({
        action: 'NAVRAT_VERZE',
        outcome: 'NEUSPECH',
      });
    });
  });

  describe('UC-03 3a, 409 a 404: nic se nezmění', () => {
    /** Nothing in the database, the bucket, Slack or the mailbox changes. */
    async function expectRejected(send: () => Test, status: number): Promise<string> {
      const before = await snapshot();
      const message = expectUserMessage(await send(), status);
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
      expect(gateway.requests).toEqual([]);
      await expectNoEmail(user.email);
      return message;
    }

    it('UC-03 3a, Q-F04-1: verze 3 už je aktuální: 409 s hláškou {message}, nic se nezmění', async () => {
      await expectRejected(() => setCurrentVersion(agent, id, { versionNumber: 3 }), 409);
      expect((await served()).text).toBe(V3);
    });

    it('409 platí i se simulací, simulace se neprovede', async () => {
      await expectRejected(
        () => setCurrentVersion(agent, id, { versionNumber: 3, simulate: 'NEDOSTUPNOST' }),
        409,
      );
    });

    it('409 po návratu: verze 1 je aktuální, druhý návrat na ni vrátí 409', async () => {
      await rollbackTo(1);
      d.slack.requests.length = 0;

      await expectRejected(() => setCurrentVersion(agent, id, { versionNumber: 1 }), 409);
    });

    it.each([
      ['nikdy nevzniklá verze 4', 4],
      ['číslo mimo rozsah sloupce', 2147483648],
    ])('Q-F04-1: %s: 404 s hláškou {message}, nic se nezmění', async (_name, versionNumber) => {
      await expectRejected(() => setCurrentVersion(agent, id, { versionNumber }), 404);
    });

    it('404: verze 4, která se nepovedla a byla odstraněna (SVC-06), nejde nastavit', async () => {
      const uploader = userWithMailbox('b08-v4');
      const failed = await uploadVersion(await d.t.loginAs(uploader), id, {
        archive: buildZip({ 'index.html': '<h1>Verze 4</h1>' }),
        simulate: 'NEDOSTUPNOST',
      });
      expect(deployResult(failed)).toMatchObject({ outcome: 'NEUSPECH', versionNumber: 4 });
      d.slack.requests.length = 0;
      await deleteMessagesTo(uploader.email);

      await expectRejected(() => setCurrentVersion(agent, id, { versionNumber: 4 }), 404);
    });

    it.each([
      ['neexistující', MISSING_ID],
      ['neplatné id', 'p-demo-klient'],
    ])('404 {"message": "Prototyp neexistuje."} pro %s prototyp', async (_name, prototypeId) => {
      const message = await expectRejected(
        () => setCurrentVersion(agent, prototypeId, { versionNumber: 1 }),
        404,
      );
      expect(message).toBe('Prototyp neexistuje.');
    });

    it('404 {"message": "Prototyp neexistuje."} pro smazaný prototyp, ani jeho verze se nezmění', async () => {
      const deleted = await seedPrototype({
        subdomain: 'demo-stary',
        versions: [{ 'index.html': 'v1' }, { 'index.html': 'v2' }],
        state: 'SMAZANY',
      });

      const message = await expectRejected(
        () => setCurrentVersion(agent, deleted.id, { versionNumber: 1 }),
        404,
      );

      expect(message).toBe('Prototyp neexistuje.');
      const p = await testPrisma.prototype.findUniqueOrThrow({
        where: { id: deleted.id },
        include: { currentVersion: true },
      });
      expect(p.currentVersion?.number).toBe(2);
    });
  });

  describe('400: neplatný požadavek, nic se nezmění', () => {
    async function expectBadRequest(body: object): Promise<void> {
      const before = await snapshot();
      const res = await setCurrentVersion(agent, id, body);
      expectUserMessage(res, 400);
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
      expect((await served()).text).toBe(V3);
    }

    it('simulate CHYBA_MAZANI u návratu nemá smysl a vrátí 400', async () => {
      await expectBadRequest({ versionNumber: 1, simulate: 'CHYBA_MAZANI' });
    });

    it('simulate s neznámou hodnotou vrátí 400', async () => {
      await expectBadRequest({ versionNumber: 1, simulate: 'VYPADEK' });
    });

    it.each([
      ['chybí', {}],
      ['null', { versionNumber: null }],
      ['řetězec', { versionNumber: '1' }],
      ['desetinné číslo', { versionNumber: 1.5 }],
      ['nula', { versionNumber: 0 }],
      ['záporné', { versionNumber: -1 }],
      ['boolean', { versionNumber: true }],
      ['pole', { versionNumber: [1] }],
    ])('versionNumber %s vrátí 400', async (_name, body) => {
      await expectBadRequest(body);
    });
  });

  describe('souběh dvou návratů téhož prototypu', () => {
    it.each([1, 2, 3])(
      'pokus %i: dva současné návraty na verzi 1: jeden 200 USPECH, druhý 409, v historii jeden návrat',
      async () => {
        const other = await d.t.loginAs('jnovak');

        const responses = await Promise.all([
          setCurrentVersion(agent, id, { versionNumber: 1 }),
          setCurrentVersion(other, id, { versionNumber: 1 }),
        ]);

        expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
        const winner = responses.find((r) => r.status === 200)!;
        expect(deployResult(winner)).toMatchObject({ outcome: 'USPECH', currentVersionNumber: 1 });
        expect(
          (await historyOf(id)).filter((e) => e.action === 'NAVRAT_VERZE').map((e) => e.outcome),
        ).toEqual(['USPECH']);
        expect(d.slack.requests).toHaveLength(1);
        expect(await currentVersionNumber()).toBe(1);
        expect((await served()).text).toBe(V1);
      },
    );

    it.each([1, 2, 3])(
      'pokus %i: současné návraty na verzi 1 a 2 se navzájem neshodí: oba USPECH, aktuální je ta, která doběhla později',
      async () => {
        const other = await d.t.loginAs('jnovak');

        const responses = await Promise.all([
          setCurrentVersion(agent, id, { versionNumber: 1 }),
          setCurrentVersion(other, id, { versionNumber: 2 }),
        ]);

        // A return must not see the other one's version in its availability check.
        expect(responses.map((r) => [r.status, deployResult(r).outcome])).toEqual([
          [200, 'USPECH'],
          [200, 'USPECH'],
        ]);
        const returns = (await historyOf(id)).filter((e) => e.action === 'NAVRAT_VERZE');
        expect(returns.map((e) => e.outcome)).toEqual(['USPECH', 'USPECH']);
        expect(returns.map((e) => e.versionNumber).sort()).toEqual([1, 2]);
        const last = returns[1].versionNumber!;
        expect(await currentVersionNumber()).toBe(last);
        expect((await served()).text).toBe(INDEX[last]);
        await expectDetailCurrent(last);
        expect(d.slack.requests).toHaveLength(2);
      },
    );
  });
});

describe('B08: konfigurace návratu', () => {
  it('simulate bez DEMO_FAULTS=true vrátí 400 a nic se nezmění', async () => {
    const d = await startDeployApp({ DEMO_FAULTS: 'false' });
    try {
      const agent = await d.t.loginAs('jnovak');
      const id = await deployVersions(agent, 'demo-klient', VERSIONS);
      d.slack.requests.length = 0;
      const before = await snapshot();

      for (const simulate of ['NEDOSTUPNOST', 'CHYBA_ZAPISU']) {
        const res = await setCurrentVersion(agent, id, { versionNumber: 1, simulate });
        expectUserMessage(res, 400);
      }
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
    } finally {
      await d.close();
    }
  });
});
