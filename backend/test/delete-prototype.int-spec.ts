import type { Response } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { HistoryResponse, PrototypeListItem } from '../src/api/api.types';
import { FaultService } from '../src/faults/fault.service';
import { StorageService } from '../src/storage/storage.service';
import { buildZip, listKeys, testPrisma, type TestUser } from './harness';
import {
  deployResult,
  expectDirEmpty,
  expectSteps,
  historyOf,
  hostOf,
  snapshot,
  startDeployApp,
  STEP,
  uploadNew,
  uploadVersion,
  urlOf,
  userWithMailbox,
  type DeployApp,
} from './harness/deploy';
import {
  DELETE_FLOW,
  deletePrototype,
  expectCzechSentence,
  expectNoEmail,
  sleep,
  STEP_DELETE,
} from './harness/deletion';
import { deleteMessagesTo } from './harness/mailpit';
import { putMany, rawRequest, seedPrototype } from './harness/prototypes';

const V1 = '<!doctype html><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><h1>Verze 2</h1>\n';
const V3 = '<!doctype html><h1>Verze 3</h1>\n';
const OTHER = '<!doctype html><h1>Jiný prototyp</h1>\n';
const archiveV3 = buildZip({ 'index.html': V3, 'app.js': 'console.log(3)' });
const NOT_FOUND = { message: 'Prototyp neexistuje.' };

describe('B09: DELETE /api/prototypes/:id (UC-04, SVC-04, SVC-08, SVC-09)', () => {
  let d: DeployApp;
  let user: TestUser;
  let agent: TestAgent;
  let id: string;
  let otherId: string;
  let keysBefore: string[];

  const served = (subdomain = 'demo-klient', path = '/') =>
    rawRequest(d.t.url, hostOf(subdomain), path);

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  // AK-15 starting point: demo-klient with versions 1 and 2 and its history, plus another prototype.
  beforeEach(async () => {
    d.slack.requests.length = 0;
    d.slack.respondWith(200);
    // Not the creator of the prototype, so the history and Slack have to name who deleted it.
    user = userWithMailbox('b09', 'pdvorak', 'Petra Dvořáková');
    agent = await d.t.loginAs(user);
    ({ id } = await seedPrototype({
      subdomain: 'demo-klient',
      versions: [{ 'index.html': V1 }, { 'index.html': V2, 'css/app.css': 'body{}' }],
    }));
    for (const [n, action] of [
      [1, 'NOVY_PROTOTYP'],
      [2, 'NOVA_VERZE'],
    ] as const)
      await testPrisma.historyEntry.create({
        data: {
          prototypeId: id,
          subdomain: 'demo-klient',
          time: new Date(`2026-11-0${n}T09:00:00.000Z`),
          user: 'jnovak',
          action,
          versionNumber: n,
          outcome: 'USPECH',
        },
      });
    ({ id: otherId } = await seedPrototype({
      subdomain: 'demo-jiny',
      versions: [{ 'index.html': OTHER }],
    }));
    keysBefore = (await listKeys()).sort();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await deleteMessagesTo(user.email);
    await expectDirEmpty(d.tmpDir);
  });

  const prototypeRow = () => testPrisma.prototype.findUniqueOrThrow({ where: { id } });
  const keysOf = (prototypeId: string) => listKeys(`${prototypeId}/`);
  const listedIds = async () =>
    ((await agent.get('/api/prototypes').expect(200)).body as PrototypeListItem[]).map((p) => p.id);

  /** Everything AK-15 requires of a deleted demo-klient. */
  async function expectDeleted(): Promise<void> {
    expect(await prototypeRow()).toMatchObject({
      state: 'SMAZANY',
      deletedAt: expect.any(Date) as unknown,
    });
    expect(await keysOf(id)).toEqual([]);
    expect((await served()).status).toBe(404);
    expect(await listedIds()).not.toContain(id);
  }

  /** Everything AK-26 requires of demo-klient after a failed deletion. */
  async function expectStillActive(): Promise<void> {
    expect(await prototypeRow()).toMatchObject({ state: 'AKTIVNI', deletedAt: null });
    expect((await listKeys()).sort()).toEqual(keysBefore);
    const res = await served();
    expect(res.status).toBe(200);
    expect(res.text).toBe(V2);
    expect(await listedIds()).toContain(id);
  }

  describe('AK-01, FR-01: jen přihlášený uživatel a jen z portálu', () => {
    it('bez session vrátí 401 a nic se nesmaže', async () => {
      const before = await snapshot();
      const res = await deletePrototype(d.t.portal(), id);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'Nepřihlášen' });
      expect(await snapshot()).toEqual(before);
    });

    it('bez hlavičky X-Portal-Request vrátí 403 a nic se nesmaže', async () => {
      const before = await snapshot();
      const res = await agent.delete(`/api/prototypes/${id}`);
      expect(res.status).toBe(403);
      expect(await snapshot()).toEqual(before);
    });
  });

  describe('UC-04 hlavní scénář (AK-15)', () => {
    it('AK-15: smazání demo-klient vrátí 200 USPECH bez adresy a čísla verze, kroky podle BPMN', async () => {
      const res = await deletePrototype(agent, id);

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'USPECH',
        action: 'SMAZANI',
        prototypeId: id,
        subdomain: 'demo-klient',
        url: null,
        versionNumber: null,
        currentVersionNumber: null,
        error: null,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectSteps(result, DELETE_FLOW.success);
    });

    it('AK-15: subdoména vrací 404 i na dalších souborech, v úložišti nejsou objekty prototypu, jiný prototyp zůstal', async () => {
      await deletePrototype(agent, id).expect(200);

      expect((await served('demo-klient', '/')).status).toBe(404);
      expect((await served('demo-klient', '/css/app.css')).status).toBe(404);
      expect(await keysOf(id)).toEqual([]);
      expect((await listKeys()).sort()).toEqual(keysBefore.filter((k) => !k.startsWith(`${id}/`)));
      expect(await keysOf(otherId)).toEqual([`${otherId}/v1/index.html`]);
      expect((await served('demo-jiny')).text).toBe(OTHER);
    });

    it('AK-15, SVC-04: stav SMAZANY s časem smazání, verze v DB zůstaly, prototyp zmizí ze seznamu a detail vrátí 404', async () => {
      const started = Date.now();
      await deletePrototype(agent, id).expect(200);

      const row = await prototypeRow();
      expect(row.state).toBe('SMAZANY');
      expect(row.deletedAt!.getTime()).toBeGreaterThanOrEqual(started - 1000);
      expect(row.deletedAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
      const versions = await testPrisma.version.findMany({
        where: { prototypeId: id },
        orderBy: { number: 'asc' },
      });
      expect(versions.map((v) => v.number)).toEqual([1, 2]);
      expect(await listedIds()).toEqual([otherId]);
      const detail = await agent.get(`/api/prototypes/${id}`);
      expect(detail.status).toBe(404);
      expect(detail.body).toEqual(NOT_FOUND);
    });

    it('AK-15, NFR-05: dřívější záznamy historie zůstaly beze změny a přibyl SMAZANI USPECH bez čísla verze', async () => {
      const before = await historyOf(id);

      await deletePrototype(agent, id).expect(200);

      const after = await historyOf(id);
      expect(after.slice(0, 2)).toEqual(before);
      expect(after).toHaveLength(3);
      expect(after[2]).toMatchObject({
        user: 'pdvorak',
        prototypeId: id,
        subdomain: 'demo-klient',
        action: 'SMAZANI',
        versionNumber: null,
        outcome: 'USPECH',
        error: null,
      });

      // FR-17: the history screen still finds the deleted prototype by its subdomain.
      const history = (
        await agent.get('/api/history').query({ subdomain: 'demo-klient' }).expect(200)
      ).body as HistoryResponse;
      expect(history.entries.map((e) => e.action)).toEqual([
        'SMAZANI',
        'NOVA_VERZE',
        'NOVY_PROTOTYP',
      ]);
      expect(history.summary).toEqual({ total: 3, failed: 0 });
      const subdomains = await agent.get('/api/history/subdomains').expect(200);
      expect(subdomains.body).toContain('demo-klient');
    });

    it.each(['PATCH', 'PUT', 'DELETE'] as const)(
      'AK-15, NFR-05: %s záznamu historie přes API neexistuje a záznam se nezmění',
      async (method) => {
        await deletePrototype(agent, id).expect(200);
        const before = await historyOf(id);

        for (const entry of before) {
          const res = await agent[method.toLowerCase() as 'patch' | 'put' | 'delete'](
            `/api/history/${entry.id}`,
          )
            .set('X-Portal-Request', '1')
            .send({ outcome: 'NEUSPECH', error: 'přepsáno' });
          expect([404, 405]).toContain(res.status);
        }

        expect(await historyOf(id)).toEqual(before);
      },
    );

    it('AK-15, SVC-09: do Slacku přijde jedna zpráva se subdoménou a autorem, bez odkazu', async () => {
      await deletePrototype(agent, id).expect(200);

      expect(d.slack.texts()).toHaveLength(1);
      const [text] = d.slack.texts();
      expect(text).toMatch(/smaz/i);
      expect(text).toContain('demo-klient');
      // Q01a postřeh 3: the login lets the reader find the change in history.
      expect(text).toContain('Autor: Petra Dvořáková (pdvorak)');
      // The prototype no longer exists, a link would lead to 404 (SVC-09).
      expect(text).not.toMatch(/https?:\/\//);
      expect(text).not.toContain(hostOf('demo-klient'));
    });

    it('AK-15, FR-15: úspěšné smazání e-mail nepošle', async () => {
      await deletePrototype(agent, id).expect(200);
      await expectNoEmail(user.email);
    });

    it('AK-15: nový prototyp demo-klient lze po smazání založit, starý zůstane smazaný a jeho historie platí', async () => {
      await deletePrototype(agent, id).expect(200);

      const res = await uploadNew(agent, 'demo-klient', { archive: archiveV3 });

      expect(res.status).toBe(200);
      const created = deployResult(res);
      expect(created).toMatchObject({
        outcome: 'USPECH',
        action: 'NOVY_PROTOTYP',
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: 1,
      });
      expect(created.prototypeId).not.toBe(id);
      expect((await served()).text).toBe(V3);
      expect(await prototypeRow()).toMatchObject({ state: 'SMAZANY' });
      expect(await keysOf(id)).toEqual([]);
      expect((await keysOf(created.prototypeId)).sort()).toEqual([
        `${created.prototypeId}/v1/app.js`,
        `${created.prototypeId}/v1/index.html`,
      ]);
      const history = (
        await agent.get('/api/history').query({ subdomain: 'demo-klient' }).expect(200)
      ).body as HistoryResponse;
      expect(history.entries.map((e) => [e.prototypeId, e.action])).toEqual([
        [created.prototypeId, 'NOVY_PROTOTYP'],
        [id, 'SMAZANI'],
        [id, 'NOVA_VERZE'],
        [id, 'NOVY_PROTOTYP'],
      ]);
    });

    it('SVC-04: prototyp s více než 1000 objekty se smaže celý, i soubory s mezerou a diakritikou', async () => {
      const many = Array.from(
        { length: 1203 },
        (_, i) => `${id}/v${(i % 2) + 1}/složka s mezerou/soubor ${i} ž.txt`,
      );
      await putMany(many);
      expect((await keysOf(id)).length).toBeGreaterThan(1200);

      const result = deployResult(await deletePrototype(agent, id).expect(200));

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, DELETE_FLOW.success);
      expect(await keysOf(id)).toEqual([]);
      expect(await keysOf(otherId)).toEqual([`${otherId}/v1/index.html`]);
      expect(await prototypeRow()).toMatchObject({ state: 'SMAZANY' });
    }, 60000);
  });

  describe('Q-F04-2: tělo požadavku bez simulace', () => {
    it.each([
      ['bez těla', undefined],
      ['s tělem {}', {}],
    ])('smazání %s projde', async (_name, body) => {
      const res = await deletePrototype(agent, id, body);
      expect(res.status).toBe(200);
      expect(deployResult(res).outcome).toBe('USPECH');
      await expectDeleted();
    });
  });

  describe('validace a neexistující prototyp', () => {
    it.each(['NEDOSTUPNOST', 'CHYBA_ZAPISU', 'NEZNAMA'])(
      'simulate %s u smazání vrátí 400 a nic se nezmění',
      async (simulate) => {
        const before = await snapshot();
        const res = await deletePrototype(agent, id, { simulate });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ message: expect.any(String) as unknown });
        expectCzechSentence((res.body as { message: string }).message);
        expect(await snapshot()).toEqual(before);
        expect(d.slack.requests).toEqual([]);
      },
    );

    it.each([
      ['neexistující', '00000000-0000-4000-8000-000000000000'],
      ['neplatné id', 'p-demo-klient'],
    ])('404 pro %s prototyp, nic se nezmění', async (_name, prototypeId) => {
      const before = await snapshot();
      const res = await deletePrototype(agent, prototypeId);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
    });

    it('404 pro smazaný prototyp, do historie nic nepřibude', async () => {
      const deleted = await seedPrototype({ subdomain: 'demo-stary', state: 'SMAZANY' });
      const before = await snapshot();
      const res = await deletePrototype(agent, deleted.id);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
      expect(await snapshot()).toEqual(before);
    });

    it('druhé smazání téhož prototypu vrátí 404 a v historii zůstane jeden SMAZANI', async () => {
      await deletePrototype(agent, id).expect(200);

      const res = await deletePrototype(agent, id);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
      expect((await historyOf(id)).filter((e) => e.action === 'SMAZANI')).toHaveLength(1);
      expect(d.slack.requests).toHaveLength(1);
    });
  });

  describe('UC-04 4a: mazání v úložišti selhalo (AK-26, SVC-04)', () => {
    it('AK-26: CHYBA_MAZANI vrátí 200 NEUSPECH s chybou pro uživatele, prototyp zůstane aktivní, v seznamu a dostupný', async () => {
      const res = await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'NEUSPECH',
        action: 'SMAZANI',
        prototypeId: id,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: null,
        currentVersionNumber: 2,
        error: expect.any(String) as unknown,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectCzechSentence(result.error);
      expectSteps(result, DELETE_FLOW.failed);
      await expectStillActive();
      const detail = await agent.get(`/api/prototypes/${id}`).expect(200);
      expect(detail.body).toMatchObject({ currentVersionNumber: 2 });
    });

    it('AK-26: v historii je SMAZANI NEUSPECH s popisem chyby, dřívější záznamy zůstaly a vidí ho detail i historie', async () => {
      const before = await historyOf(id);

      await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' }).expect(200);

      const after = await historyOf(id);
      expect(after.slice(0, 2)).toEqual(before);
      expect(after).toHaveLength(3);
      expect(after[2]).toMatchObject({
        user: 'pdvorak',
        subdomain: 'demo-klient',
        action: 'SMAZANI',
        versionNumber: null,
        outcome: 'NEUSPECH',
      });
      expectCzechSentence(after[2].error);

      const detail = await agent.get(`/api/prototypes/${id}`).expect(200);
      expect((detail.body as { history: unknown[] }).history[0]).toMatchObject({
        action: 'SMAZANI',
        outcome: 'NEUSPECH',
        versionNumber: null,
        error: after[2].error,
      });
      const history = (
        await agent.get('/api/history').query({ subdomain: 'demo-klient' }).expect(200)
      ).body as HistoryResponse;
      expect(history.summary).toEqual({ total: 3, failed: 1 });
    });

    it('AK-26: do Slacku nic nepřijde a e-mail se nepošle (SVC-06 a SVC-07 se u smazání nevolají)', async () => {
      await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' }).expect(200);

      expect(d.slack.requests).toEqual([]);
      await expectNoEmail(user.email);
    });

    it('AK-26: po obnovení přístupu opakované smazání projde', async () => {
      await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' }).expect(200);

      const result = deployResult(await deletePrototype(agent, id).expect(200));

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, DELETE_FLOW.success);
      await expectDeleted();
      expect((await historyOf(id)).slice(2).map((e) => [e.action, e.outcome])).toEqual([
        ['SMAZANI', 'NEUSPECH'],
        ['SMAZANI', 'USPECH'],
      ]);
      expect(d.slack.texts()).toHaveLength(1);
    });

    it('AK-26: úložiště mazání odmítne i bez simulace v požadavku: stejný výsledek', async () => {
      const res = await d.t.app
        .get(FaultService, { strict: false })
        .during({ kind: 'delete', prototypeId: id }, async () => deletePrototype(agent, id));

      expect(res.status).toBe(200);
      const result = deployResult(res);

      expect(result).toMatchObject({ outcome: 'NEUSPECH', action: 'SMAZANI' });
      expectCzechSentence(result.error);
      expectSteps(result, DELETE_FLOW.failed);
      await expectStillActive();
      expect((await historyOf(id))[2]).toMatchObject({ action: 'SMAZANI', outcome: 'NEUSPECH' });
      expect(d.slack.requests).toEqual([]);
    });

    it('simulace platí jen pro svůj požadavek, jiný prototyp se smaže', async () => {
      await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' }).expect(200);

      const result = deployResult(await deletePrototype(agent, otherId).expect(200));

      expect(result.outcome).toBe('USPECH');
      expect(await keysOf(otherId)).toEqual([]);
    });
  });

  describe('simulace bez DEMO_FAULTS', () => {
    let plain: DeployApp;
    let plainAgent: TestAgent;

    beforeAll(async () => {
      plain = await startDeployApp({ DEMO_FAULTS: 'false' });
    });

    afterAll(() => plain.close());

    beforeEach(async () => {
      plainAgent = await plain.t.loginAs(user);
    });

    it('CHYBA_MAZANI vrátí 400 a nic se nezmění', async () => {
      const before = await snapshot();
      const res = await deletePrototype(plainAgent, id, { simulate: 'CHYBA_MAZANI' });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: expect.any(String) as unknown });
      expect(await snapshot()).toEqual(before);
      expect(plain.slack.requests).toEqual([]);
    });

    it('bez simulace smazání projde', async () => {
      const res = await deletePrototype(plainAgent, id, {});
      expect(res.status).toBe(200);
      expect(deployResult(res).outcome).toBe('USPECH');
      expect(await keysOf(id)).toEqual([]);
    });
  });

  describe('SVC-08, SVC-09: selhání historie a Slacku smazání nevrací', () => {
    afterEach(async () => {
      await testPrisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS b09_fail_history ON "HistoryEntry"',
      );
      await testPrisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS b09_fail_history()');
    });

    it('AK-15: Slack odpoví 500, smazání přesto skončí USPECH a krok Slacku je CHYBA', async () => {
      d.slack.respondWith(500);

      const result = deployResult(await deletePrototype(agent, id).expect(200));

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, [...DELETE_FLOW.success.slice(0, -1), [STEP.slack, 'CHYBA']]);
      expect(d.slack.requests).toHaveLength(1);
      await expectDeleted();
      expect((await historyOf(id))[2]).toMatchObject({ action: 'SMAZANI', outcome: 'USPECH' });
    });

    it('SVC-08: zápis do historie selže, smazání zůstane, uživatel vidí varování a Slack se pošle i tak', async () => {
      // A real database refusing the insert, as when the history table is unavailable.
      await testPrisma.$executeRawUnsafe(`CREATE FUNCTION b09_fail_history() RETURNS trigger
        LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'b09: historie nedostupná'; END $$`);
      await testPrisma.$executeRawUnsafe(`CREATE TRIGGER b09_fail_history BEFORE INSERT ON "HistoryEntry"
        FOR EACH ROW EXECUTE FUNCTION b09_fail_history()`);

      const res = await deletePrototype(agent, id);

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result.outcome).toBe('USPECH');
      expect(result.warnings).toEqual(['Záznam v historii se nepodařilo zapsat.']);
      expectSteps(result, [
        [STEP_DELETE, 'OK'],
        [STEP.history, 'CHYBA'],
        [STEP.slack, 'OK'],
      ]);
      await expectDeleted();
      expect(await historyOf(id)).toHaveLength(2);
      expect(d.slack.texts()).toHaveLength(1);
    });
  });

  describe('souběh smazání s jinou změnou téhož prototypu', () => {
    const NEW_VERSION_STATUSES = [200, 404];
    // Long enough for the other request to finish when nothing makes it wait.
    const WAIT_FOR_OTHER_MS = 3000;

    it('dvě souběžná smazání: jedno projde, druhé vrátí 404, v historii i ve Slacku je smazání jednou', async () => {
      const [a, b] = await Promise.all([deletePrototype(agent, id), deletePrototype(agent, id)]);

      expect([a.status, b.status].sort()).toEqual([200, 404]);
      const ok = a.status === 200 ? a : b;
      expect(deployResult(ok).outcome).toBe('USPECH');
      await expectDeleted();
      expect((await historyOf(id)).filter((e) => e.action === 'SMAZANI')).toEqual([
        expect.objectContaining({ outcome: 'USPECH' }),
      ]);
      expect(d.slack.requests).toHaveLength(1);
    });

    it('smazání přijde, zatímco se zapisuje nová verze: po obou je prototyp smazaný a v úložišti nic nezůstane', async () => {
      const storage = d.t.app.get(StorageService, { strict: false });
      const writeFiles = storage.writeFiles.bind(storage);
      let deletion: Promise<Response> | undefined;
      jest.spyOn(storage, 'writeFiles').mockImplementation(async (version, files) => {
        if (version.prototypeId === id && !deletion) {
          deletion = deletePrototype(agent, id).then((r) => r);
          // A deletion that waits for the upload must not block it forever.
          await Promise.race([deletion, sleep(WAIT_FOR_OTHER_MS)]);
        }
        return writeFiles(version, files);
      });

      const upload = await uploadVersion(agent, id, { archive: archiveV3 });

      expect(deletion).toBeDefined();
      const deleted = await deletion!;
      expect(NEW_VERSION_STATUSES).toContain(upload.status);
      expect(deleted.status).toBe(200);
      expect(deployResult(deleted).outcome).toBe('USPECH');
      await expectDeleted();
      expect(
        (await historyOf(id)).filter((e) => e.action === 'SMAZANI' && e.outcome === 'USPECH'),
      ).toHaveLength(1);
    });

    it('nová verze přijde hned po smazání souborů: po obou je prototyp smazaný a v úložišti nic nezůstane', async () => {
      const storage = d.t.app.get(StorageService, { strict: false });
      const deletePrefix = storage.deletePrefix.bind(storage);
      let upload: Promise<Response> | undefined;
      jest.spyOn(storage, 'deletePrefix').mockImplementation(async (prototypeId) => {
        await deletePrefix(prototypeId);
        if (prototypeId === id && !upload) {
          upload = uploadVersion(agent, id, { archive: archiveV3 }).then((r) => r);
          // An upload that waits for the deletion must not block it forever.
          await Promise.race([upload, sleep(WAIT_FOR_OTHER_MS)]);
        }
      });

      const deleted = await deletePrototype(agent, id);

      expect(upload).toBeDefined();
      const uploaded = await upload!;
      expect(deleted.status).toBe(200);
      expect(deployResult(deleted).outcome).toBe('USPECH');
      expect(NEW_VERSION_STATUSES).toContain(uploaded.status);
      await expectDeleted();
      expect(
        (await historyOf(id)).filter((e) => e.action === 'SMAZANI' && e.outcome === 'USPECH'),
      ).toHaveLength(1);
    });
  });
});
