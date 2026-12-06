import type { Response } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { AvailabilityCheck } from '../src/deploy/availability-check';
import { FaultService } from '../src/faults/fault.service';
import { buildZip, listKeys, testPrisma, type TestUser } from './harness';
import {
  allowStatements,
  deployResult,
  expectDirEmpty,
  expectSteps,
  FLOW,
  historyOf,
  hostOf,
  refuseStatement,
  snapshot,
  startDeployApp,
  STEP,
  uploadVersion,
  urlOf,
  userWithMailbox,
  type DeployApp,
} from './harness/deploy';
import { captureLogs } from './harness/logs';
import { deleteMessagesTo, messagesTo, waitForMessage } from './harness/mailpit';
import { rawRequest, seedPrototype } from './harness/prototypes';
import { setCurrentVersion } from './harness/rollback';

const V1 = '<!doctype html><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><h1>Verze 2</h1>\n';
const V3 = '<!doctype html><h1>Verze 3</h1>\n';
const archiveV3 = buildZip({ 'index.html': V3, 'app.js': 'console.log(3)' });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const served = async (d: DeployApp, path = '/') => rawRequest(d.t.url, hostOf('demo-klient'), path);

describe('B07: POST /api/prototypes/:id/versions (UC-02, SVC-02, SVC-05 až SVC-09)', () => {
  let d: DeployApp;
  let user: TestUser;
  let agent: TestAgent;
  let id: string;
  let keysV1V2: string[];

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  // AK-11 starting point: versions 1 and 2, posledni_cislo_verze 2, version 2 current.
  beforeEach(async () => {
    d.slack.requests.length = 0;
    d.slack.respondWith(200);
    user = userWithMailbox('b07-verze');
    agent = await d.t.loginAs(user);
    ({ id } = await seedPrototype({
      subdomain: 'demo-klient',
      versions: [{ 'index.html': V1 }, { 'index.html': V2, 'old.css': 'body{}' }],
    }));
    keysV1V2 = (await listKeys()).sort();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await allowStatements();
    await deleteMessagesTo(user.email);
    await expectDirEmpty(d.tmpDir);
  });

  async function currentVersionNumber(): Promise<number | null> {
    const p = await testPrisma.prototype.findUniqueOrThrow({
      where: { id },
      include: { currentVersion: true },
    });
    return p.currentVersion?.number ?? null;
  }

  async function versionNumbers(): Promise<number[]> {
    const versions = await testPrisma.version.findMany({
      where: { prototypeId: id },
      orderBy: { number: 'asc' },
    });
    return versions.map((v) => v.number);
  }

  /** The state AK-12 and AK-27 require after a failed version 3. */
  async function expectVersion2Kept(): Promise<void> {
    expect(await currentVersionNumber()).toBe(2);
    expect(await versionNumbers()).toEqual([1, 2]);
    // Version 3 never stays in the bucket, versions 1 and 2 are untouched (NFR-06).
    expect((await listKeys()).sort()).toEqual(keysV1V2);
    const res = await served(d);
    expect(res.status).toBe(200);
    expect(res.text).toBe(V2);
    // Numbers of failed versions are never reused (FR-08).
    expect(
      (await testPrisma.prototype.findUniqueOrThrow({ where: { id } })).lastVersionNumber,
    ).toBe(3);
  }

  describe('UC-02 hlavní scénář', () => {
    it('AK-11: verze 1 a 2, aktuální 2, nový archiv: aktuální je verze 3, subdoména je stejná a vrací nový obsah', async () => {
      const res = await uploadVersion(agent, id, { archive: archiveV3 });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'USPECH',
        action: 'NOVA_VERZE',
        prototypeId: id,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: 3,
        currentVersionNumber: 3,
        error: null,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectSteps(result, FLOW.success);

      expect((await served(d)).text).toBe(V3);
      expect(await currentVersionNumber()).toBe(3);
      expect(await versionNumbers()).toEqual([1, 2, 3]);
      const prototype = await testPrisma.prototype.findUniqueOrThrow({ where: { id } });
      expect(prototype).toMatchObject({
        subdomain: 'demo-klient',
        state: 'AKTIVNI',
        lastVersionNumber: 3,
      });
      expect((await listKeys()).sort()).toEqual(
        [...keysV1V2, `${id}/v3/app.js`, `${id}/v3/index.html`].sort(),
      );
      expect(await historyOf(id)).toEqual([
        expect.objectContaining({
          user: 'jnovak',
          action: 'NOVA_VERZE',
          versionNumber: 3,
          outcome: 'USPECH',
          error: null,
        }),
      ]);
      // The detail of the prototype shows the new current version.
      const detail = await agent.get(`/api/prototypes/${id}`).expect(200);
      expect(detail.body).toMatchObject({ currentVersionNumber: 3 });
    });

    it('SVC-02: verze 3 má cestu <id>/v3/, velikost, počet souborů, autora a popis', async () => {
      await uploadVersion(agent, id, { archive: archiveV3, description: 'Úprava formuláře' });

      const version = await testPrisma.version.findFirstOrThrow({
        where: { prototypeId: id, number: 3 },
      });
      expect(version).toMatchObject({
        storagePath: `${id}/v3/`,
        description: 'Úprava formuláře',
        sizeBytes: BigInt(Buffer.byteLength(V3) + Buffer.byteLength('console.log(3)')),
        fileCount: 2,
        uploadedBy: 'jnovak',
      });
    });

    it('FR-04: nová verze subdoménu nemění, ani když formulář pole subdomain pošle', async () => {
      const res = await uploadVersion(agent, id, {
        archive: archiveV3,
        fields: { subdomain: 'jina-subdomena' },
      });

      expect(deployResult(res).subdomain).toBe('demo-klient');
      expect((await testPrisma.prototype.findUniqueOrThrow({ where: { id } })).subdomain).toBe(
        'demo-klient',
      );
      expect((await served(d)).text).toBe(V3);
    });

    it('AK-17: úspěšná nová verze s popisem „Úprava formuláře“: do Slacku přijde odkaz, číslo verze, autor a popis', async () => {
      await uploadVersion(agent, id, { archive: archiveV3, description: 'Úprava formuláře' });

      expect(d.slack.texts()).toHaveLength(1);
      const [text] = d.slack.texts();
      expect(text).toContain(urlOf('demo-klient'));
      expect(text).toMatch(/verze\W*3\b/i);
      expect(text).toContain('Jan Novák');
      expect(text).toContain('Úprava formuláře');
    });

    it('AK-17: když odeslání do Slacku selže, změna přesto skončí USPECH', async () => {
      d.slack.respondWith(500);

      const result = deployResult(
        await uploadVersion(agent, id, { archive: archiveV3, description: 'Úprava formuláře' }),
      );

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, [...FLOW.success.slice(0, -1), [STEP.slack, 'CHYBA']]);
      expect(await currentVersionNumber()).toBe(3);
      expect((await historyOf(id))[0]).toMatchObject({ outcome: 'USPECH', versionNumber: 3 });
    });
  });

  describe('FR-15: e-mail jen při neúspěchu', () => {
    it('úspěšná nová verze e-mail nepošle', async () => {
      await uploadVersion(agent, id, { archive: archiveV3 });
      await sleep(300);
      expect(await messagesTo(user.email)).toEqual([]);
    });
  });

  describe('UC-02 4a: kontrola neprošla', () => {
    it('422 jen s chybami archivu, subdoména se u nové verze nekontroluje, nic se neuloží ani nezvýší', async () => {
      const before = await snapshot();

      const res = await uploadVersion(agent, id, {
        archive: buildZip({ 'projekt/index.html': V3 }),
      });

      expect(res.status).toBe(422);
      // demo-klient is taken by this very prototype, S3 must not appear.
      expect(res.body).toEqual({
        errors: [
          {
            rule: 'K3',
            file: null,
            message: 'V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.',
          },
        ],
        total: 1,
      });
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
    });

    it('AK-30: popis s 501 znaky vrátí 400 a nic se neuloží', async () => {
      const before = await snapshot();
      const res = await uploadVersion(agent, id, {
        archive: archiveV3,
        description: 'x'.repeat(501),
      });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: expect.stringContaining('500') as unknown });
      expect(await snapshot()).toEqual(before);
    });

    it.each([
      ['neexistující', '00000000-0000-4000-8000-000000000000'],
      ['neplatné id', 'p-demo-klient'],
    ])('404 pro %s prototyp, nic se neuloží', async (_name, prototypeId) => {
      const before = await snapshot();
      const res = await uploadVersion(agent, prototypeId, { archive: archiveV3 });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ message: 'Prototyp neexistuje.' });
      expect(await snapshot()).toEqual(before);
    });

    it('404 pro smazaný prototyp', async () => {
      const deleted = await seedPrototype({
        subdomain: 'demo-stary',
        versions: [{ 'index.html': V1 }],
        state: 'SMAZANY',
      });
      const res = await uploadVersion(agent, deleted.id, { archive: archiveV3 });
      expect(res.status).toBe(404);
      expect(await versionNumbers()).toEqual([1, 2]);
    });
  });

  describe('UC-02 5a, 6a: nová verze se nepovedla (FR-14, FR-15, SVC-06, SVC-07)', () => {
    it('AK-12: test dostupnosti verze 3 selže: aktuální zůstává 2, verze 3 neexistuje, v historii NEUSPECH s popisem, e-mail, do Slacku nic', async () => {
      const res = await uploadVersion(agent, id, { archive: archiveV3, simulate: 'NEDOSTUPNOST' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'NEUSPECH',
        action: 'NOVA_VERZE',
        prototypeId: id,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: 3,
        currentVersionNumber: 2,
        error: expect.stringMatching(/HTTP 500/) as unknown,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectSteps(result, FLOW.unavailable);
      await expectVersion2Kept();

      const history = await historyOf(id);
      expect(history).toEqual([
        expect.objectContaining({
          user: 'jnovak',
          action: 'NOVA_VERZE',
          versionNumber: 3,
          outcome: 'NEUSPECH',
          error: expect.stringMatching(/HTTP 500/) as unknown,
        }),
      ]);

      const mail = await waitForMessage(user.email);
      expect(mail.Subject).toContain('demo-klient');
      expect(mail.Text).toContain('Nová verze');
      expect(mail.Text).toMatch(/verze\W*3\b/i);
      expect(mail.Text).toContain(history[0].error!);
      // Q01a postřeh 2: the prototype still serves version 2, so the link stays.
      expect(mail.Text).toContain(urlOf('demo-klient'));
      expect(d.slack.requests).toEqual([]);
    });

    it('AK-12: další nahraná verze dostane číslo 4', async () => {
      await uploadVersion(agent, id, { archive: archiveV3, simulate: 'NEDOSTUPNOST' });

      const res = await uploadVersion(agent, id, { archive: archiveV3 });

      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'USPECH',
        versionNumber: 4,
        currentVersionNumber: 4,
      });
      expect(await versionNumbers()).toEqual([1, 2, 4]);
      expect((await listKeys(`${id}/v4/`)).sort()).toEqual([
        `${id}/v4/app.js`,
        `${id}/v4/index.html`,
      ]);
      expect(await listKeys(`${id}/v3/`)).toEqual([]);
      expect((await served(d)).text).toBe(V3);
      expect((await historyOf(id)).map((e) => [e.versionNumber, e.outcome])).toEqual([
        [3, 'NEUSPECH'],
        [4, 'USPECH'],
      ]);
    });

    it('AK-27: úložiště zápis odmítne: aktuální zůstává 2, v historii NOVA_VERZE NEUSPECH s popisem chyby zápisu, e-mail', async () => {
      const res = await uploadVersion(agent, id, { archive: archiveV3, simulate: 'CHYBA_ZAPISU' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'NOVA_VERZE',
        url: urlOf('demo-klient'),
        versionNumber: 3,
        currentVersionNumber: 2,
        warnings: [],
      });
      expect(result.error?.trim()).toBeTruthy();
      expectSteps(result, FLOW.writeFailed);
      await expectVersion2Kept();

      const [entry] = await historyOf(id);
      expect(entry).toMatchObject({ action: 'NOVA_VERZE', versionNumber: 3, outcome: 'NEUSPECH' });
      expect(entry.error).toMatch(/úložiště|uložit|zápis/i);
      expect((await waitForMessage(user.email)).Text).toContain(entry.error!);
      expect(d.slack.requests).toEqual([]);
    });

    it('oprava review B07 kolo 1 bod 3, AK-27: historie, odpověď i e-mail říkají, že selhal zápis do úložiště', async () => {
      const res = await uploadVersion(agent, id, { archive: archiveV3, simulate: 'CHYBA_ZAPISU' });

      const result = deployResult(res);
      const save = result.steps.find((s) => s.name === STEP.save)!;
      expect(save.detail).toMatch(/úložiště/);
      expect(result.error).toContain(save.detail);
      expect(result.error).not.toMatch(/databáz/);
      const [entry] = await historyOf(id);
      expect(entry.error).toBe(result.error);
      expect((await waitForMessage(user.email)).Text).toContain(save.detail);
    });

    it('oprava review B07 kolo 1 bod 3: databáze odmítne záznam verze: historie, odpověď i e-mail říkají databáze, soubory verze 3 se smažou', async () => {
      await refuseStatement('b07_fail_version_insert', 'Version', 'INSERT');

      const res = await uploadVersion(agent, id, { archive: archiveV3 });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        versionNumber: 3,
        currentVersionNumber: 2,
      });
      expectSteps(result, FLOW.writeFailed);
      const save = result.steps.find((s) => s.name === STEP.save)!;
      expect(save.detail).toMatch(/databáz/);
      expect(save.detail).not.toMatch(/úložiště/);
      expect(result.error).toContain(save.detail);
      await expectVersion2Kept();
      const [entry] = await historyOf(id);
      expect(entry).toMatchObject({ outcome: 'NEUSPECH', error: result.error });
      expect((await waitForMessage(user.email)).Text).toContain(save.detail);
    });

    it('SVC-06 selže (úložiště odmítne mazání): 200 NEUSPECH, chyba obnovení se zaloguje, je v historii i v odpovědi a e-mail se pošle', async () => {
      const logs = captureLogs();
      // Storage refuses deletes of this prototype, so the files of version 3 cannot be removed.
      const res = await d.t.app
        .get(FaultService, { strict: false })
        .during({ kind: 'delete', prototypeId: id }, async () =>
          uploadVersion(agent, id, { archive: archiveV3, simulate: 'NEDOSTUPNOST' }),
        );

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, [
        [STEP.check, 'OK'],
        [STEP.save, 'OK'],
        [STEP.test, 'CHYBA'],
        [STEP.restore, 'CHYBA'],
        [STEP.email, 'OK'],
      ]);
      expect(result.error).toMatch(/HTTP 500/);
      expect(result.error).toMatch(/obnov/i);
      // The pointer goes back first, the visitors see version 2 even with the files left behind.
      expect(await currentVersionNumber()).toBe(2);
      expect((await served(d)).text).toBe(V2);

      const [entry] = await historyOf(id);
      expect(entry).toMatchObject({ action: 'NOVA_VERZE', versionNumber: 3, outcome: 'NEUSPECH' });
      expect(entry.error).toMatch(/HTTP 500/);
      expect(entry.error).toMatch(/obnov/i);
      expect((await waitForMessage(user.email)).Text).toMatch(/obnov/i);
      expect(logs.problems().some((e) => e.level === 'error')).toBe(true);
      expect(d.slack.requests).toEqual([]);
    });
  });

  describe('oprava review B07 kolo 1 bod 5: SVC-06 selže, odpověď popisuje skutečný stav', () => {
    async function versionId(number: number): Promise<string> {
      const v = await testPrisma.version.findUniqueOrThrow({
        where: { prototypeId_number: { prototypeId: id, number } },
      });
      return v.id;
    }

    it('vrácení ukazatele na verzi 2 selže: subdoména dál obsluhuje verzi 3, odpověď má aktuální 3 a adresu, verze 3 se nesmaže', async () => {
      const v2 = await versionId(2);
      await refuseStatement(
        'b07_fail_pointer',
        'Prototype',
        'UPDATE',
        `NEW."currentVersionId" = '${v2}' AND OLD."currentVersionId" IS DISTINCT FROM NEW."currentVersionId"`,
      );

      const res = await uploadVersion(agent, id, { archive: archiveV3, simulate: 'NEDOSTUPNOST' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        versionNumber: 3,
        currentVersionNumber: 3,
        url: urlOf('demo-klient'),
      });
      expect(result.error).toMatch(/obnov/i);
      expect(result.steps.find((s) => s.name === STEP.restore)?.status).toBe('CHYBA');
      expect(await currentVersionNumber()).toBe(3);
      expect(await versionNumbers()).toEqual([1, 2, 3]);
      expect((await listKeys(`${id}/v3/`)).sort()).toEqual([
        `${id}/v3/app.js`,
        `${id}/v3/index.html`,
      ]);
      expect((await served(d)).text).toBe(V3);
      expect((await historyOf(id))[0]).toMatchObject({ outcome: 'NEUSPECH', error: result.error });
      await waitForMessage(user.email);
    });

    it('smazání záznamu verze 3 selže: obnovení pokračuje a smaže soubory verze 3, aktuální je 2', async () => {
      const logs = captureLogs();
      await refuseStatement('b07_fail_version_delete', 'Version', 'DELETE');

      const res = await uploadVersion(agent, id, { archive: archiveV3, simulate: 'NEDOSTUPNOST' });

      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        currentVersionNumber: 2,
        url: urlOf('demo-klient'),
      });
      expect(result.error).toMatch(/obnov/i);
      expect(await currentVersionNumber()).toBe(2);
      expect(await listKeys(`${id}/v3/`)).toEqual([]);
      expect((await served(d)).text).toBe(V2);
      expect(logs.all()).toContain('b07_fail_version_delete');
    });

    it('selže smazání záznamu i souborů: obě chyby jsou v logu', async () => {
      const logs = captureLogs();
      await refuseStatement('b07_fail_version_delete', 'Version', 'DELETE');

      const res = await d.t.app
        .get(FaultService, { strict: false })
        .during({ kind: 'delete', prototypeId: id }, async () =>
          uploadVersion(agent, id, { archive: archiveV3, simulate: 'NEDOSTUPNOST' }),
        );

      const result = deployResult(res);
      expect(result).toMatchObject({ outcome: 'NEUSPECH', currentVersionNumber: 2 });
      const errors = logs
        .problems()
        .filter((e) => e.level === 'error')
        .map((e) => e.text)
        .join('\n');
      expect(errors).toContain('b07_fail_version_delete');
      expect(errors).toContain('StorageDeleteError');
    });
  });

  describe('oprava review B07 kolo 1 bod 2: souběh nové verze s návratem na verzi téhož prototypu (zámek B08)', () => {
    // Long enough for the other request to finish when nothing makes it wait.
    const WAIT_FOR_OTHER_MS = 3000;

    /** Sends `other` while the first availability check runs, then lets that check go on. */
    function duringFirstCheck(other: () => Promise<Response>): () => Promise<Response> {
      const availability = d.t.app.get(AvailabilityCheck, { strict: false });
      const check = availability.check.bind(availability);
      let second: Promise<Response> | undefined;
      jest.spyOn(availability, 'check').mockImplementation(async (subdomain, sha256) => {
        if (!second) {
          second = other();
          await Promise.race([second, sleep(WAIT_FOR_OTHER_MS)]);
        }
        return check(subdomain, sha256);
      });
      return () => {
        if (!second) throw new Error('druhý požadavek se neodeslal');
        return second;
      };
    }

    const returnTo1 = () => setCurrentVersion(agent, id, { versionNumber: 1 }).then((r) => r);
    const upload3 = () => uploadVersion(agent, id, { archive: archiveV3 }).then((r) => r);

    it('návrat na verzi 1 přijde během testu dostupnosti verze 3: obě USPECH, nakonec aktuální 1', async () => {
      const second = duringFirstCheck(returnTo1);

      const upload = await upload3();
      const back = await second();

      // Without the lock the return makes version 1 current while version 3 is tested, the test
      // of version 3 fails and SVC-06 points the subdomain at version 2.
      expect([upload, back].map((r) => [r.status, deployResult(r).outcome])).toEqual([
        [200, 'USPECH'],
        [200, 'USPECH'],
      ]);
      expect(await currentVersionNumber()).toBe(1);
      expect(await versionNumbers()).toEqual([1, 2, 3]);
      expect((await served(d)).text).toBe(V1);
      expect((await historyOf(id)).map((e) => [e.action, e.versionNumber, e.outcome])).toEqual([
        ['NOVA_VERZE', 3, 'USPECH'],
        ['NAVRAT_VERZE', 1, 'USPECH'],
      ]);
    });

    it('verze 3 přijde během testu dostupnosti návratu na verzi 1: obě USPECH, nakonec aktuální 3', async () => {
      const second = duringFirstCheck(upload3);

      const back = await returnTo1();
      const upload = await second();

      // Without the lock version 3 becomes current during the test of version 1, the return fails
      // and its SVC-06 points the subdomain at version 2, so the successful version 3 is not served.
      expect([back, upload].map((r) => [r.status, deployResult(r).outcome])).toEqual([
        [200, 'USPECH'],
        [200, 'USPECH'],
      ]);
      expect(await currentVersionNumber()).toBe(3);
      expect((await served(d)).text).toBe(V3);
      expect((await historyOf(id)).map((e) => [e.action, e.versionNumber, e.outcome])).toEqual([
        ['NAVRAT_VERZE', 1, 'USPECH'],
        ['NOVA_VERZE', 3, 'USPECH'],
      ]);
    });
  });
});
