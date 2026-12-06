import type TestAgent from 'supertest/lib/agent';
import { listKeys, testPrisma, type TestUser } from './harness';
import {
  allowStatements,
  deployResult,
  expectSteps,
  historyOf,
  refuseStatement,
  snapshot,
  startDeployApp,
  userWithMailbox,
  type DeployApp,
} from './harness/deploy';
import {
  DELETE_FLOW,
  deletePrototype,
  expectCzechSentence,
  expectNoEmail,
  STEP_DELETE,
} from './harness/deletion';
import { deleteMessagesTo } from './harness/mailpit';
import { putMany, seedPrototype } from './harness/prototypes';
import { setCurrentVersion } from './harness/rollback';
import { startS3Proxy, type S3Proxy } from './harness/s3-stub';

const V1 = '<!doctype html><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><h1>Verze 2</h1>\n';
const HISTORY_FAILED = 'Záznam v historii se nepodařilo zapsat.';
const STORAGE_DETAIL = 'Mazání souborů v úložišti selhalo.';
const STATE_DETAIL = 'Změna stavu prototypu v databázi selhala.';
const INVALID_JSON = { message: 'Tělo požadavku není platný JSON.' };

describe('B09a: smazání a návrat, doladění po review', () => {
  let d: DeployApp;
  let user: TestUser;
  let agent: TestAgent;
  let id: string;

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  beforeEach(async () => {
    d.slack.requests.length = 0;
    d.slack.respondWith(200);
    user = userWithMailbox('b09a', 'pdvorak', 'Petra Dvořáková');
    agent = await d.t.loginAs(user);
    ({ id } = await seedPrototype({
      subdomain: 'demo-klient',
      versions: [{ 'index.html': V1 }, { 'index.html': V2, 'css/app.css': 'body{}' }],
    }));
  });

  afterEach(async () => {
    await allowStatements();
    await deleteMessagesTo(user.email);
  });

  const prototypeRow = () => testPrisma.prototype.findUniqueOrThrow({ where: { id } });

  describe('bod 3: tělo jiného typu než JSON se odmítne 415 a nic se neprovede', () => {
    const bodies = [
      ['text/plain', '{"simulate":"CHYBA_MAZANI"}'],
      ['application/x-www-form-urlencoded', 'simulate=CHYBA_MAZANI'],
      [
        'multipart/form-data; boundary=x',
        '--x\r\nContent-Disposition: form-data; name="simulate"\r\n\r\nCHYBA_MAZANI\r\n--x--\r\n',
      ],
    ];

    it.each(bodies)(
      'B09a-3: DELETE s tělem %s vrátí 415 s českou hláškou a prototyp nesmaže',
      async (type, body) => {
        const before = await snapshot();

        const res = await agent
          .delete(`/api/prototypes/${id}`)
          .set('X-Portal-Request', '1')
          .set('Content-Type', type)
          .send(body);

        expect(res.status).toBe(415);
        expect(res.body).toEqual({ message: expect.any(String) as unknown });
        expectCzechSentence((res.body as { message: string }).message);
        expect(await snapshot()).toEqual(before);
        expect(d.slack.requests).toEqual([]);
      },
    );

    it.each([
      ['text/plain', '{"versionNumber":1}'],
      ['application/x-www-form-urlencoded', 'versionNumber=1'],
    ])('B09a-3: POST current-version s tělem %s vrátí 415 a verzi nezmění', async (type, body) => {
      const before = await snapshot();

      const res = await agent
        .post(`/api/prototypes/${id}/current-version`)
        .set('X-Portal-Request', '1')
        .set('Content-Type', type)
        .send(body);

      expect(res.status).toBe(415);
      expect(res.body).toEqual({ message: expect.any(String) as unknown });
      expectCzechSentence((res.body as { message: string }).message);
      expect(await snapshot()).toEqual(before);
    });

    it('B09a-3: DELETE s JSON a charset projde, Content-Length 0 bez typu je smazání bez těla', async () => {
      const { id: otherId } = await seedPrototype({
        subdomain: 'demo-jiny',
        versions: [{ 'index.html': V1 }],
      });

      const json = await agent
        .delete(`/api/prototypes/${id}`)
        .set('X-Portal-Request', '1')
        .set('Content-Type', 'application/json; charset=utf-8')
        .send('{}');
      const empty = await agent
        .delete(`/api/prototypes/${otherId}`)
        .set('X-Portal-Request', '1')
        .set('Content-Length', '0');

      expect([json.status, empty.status]).toEqual([200, 200]);
      expect([deployResult(json).outcome, deployResult(empty).outcome]).toEqual([
        'USPECH',
        'USPECH',
      ]);
    });
  });

  describe('bod 4: nevalidní JSON vrací českou 400 {message} bez polí Nestu', () => {
    it.each([
      [
        'DELETE /api/prototypes/:id',
        (a: TestAgent, pid: string) => a.delete(`/api/prototypes/${pid}`),
      ],
      [
        'POST /api/prototypes/:id/current-version',
        (a: TestAgent, pid: string) => a.post(`/api/prototypes/${pid}/current-version`),
      ],
      ['POST /auth/logout', (a: TestAgent) => a.post('/auth/logout')],
    ])(
      'B09a-4: %s s nevalidním JSON: 400 jen s českou hláškou, nic se nezmění',
      async (_n, req) => {
        const before = await snapshot();

        const res = await req(agent, id)
          .set('X-Portal-Request', '1')
          .set('Content-Type', 'application/json')
          .send('{"simulate": "CHYBA_MAZANI"');

        expect(res.status).toBe(400);
        expect(res.body).toEqual(INVALID_JSON);
        expect(await snapshot()).toEqual(before);
      },
    );

    it('B09a-4: vlastní hlášky 400, 404 a 409 zůstanou beze změny', async () => {
      expect((await setCurrentVersion(agent, id, { versionNumber: 0 })).body).toEqual({
        message: 'Číslo verze musí být celé číslo od 1.',
      });
      expect((await setCurrentVersion(agent, id, { versionNumber: 7 })).body).toEqual({
        message: 'Verze 7 neexistuje.',
      });
      expect((await setCurrentVersion(agent, id, { versionNumber: 2 })).body).toEqual({
        message: 'Verze 2 už je aktuální.',
      });
    });
  });

  describe('bod 1, 6: soubory smazané, zápis stavu do databáze selhal', () => {
    it('B09a-1: SMAZANY se nezapíše: NEUSPECH s detailem o databázi, prototyp zůstane AKTIVNI, soubory jsou pryč, historie NEUSPECH, nic do Slacku ani e-mailem', async () => {
      await refuseStatement('b09a_fail_state', 'Prototype', 'UPDATE', `NEW.state = 'SMAZANY'`);

      const res = await deletePrototype(agent, id);

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'SMAZANI',
        versionNumber: null,
        currentVersionNumber: 2,
        warnings: [],
      });
      expectCzechSentence(result.error);
      expectSteps(result, DELETE_FLOW.failed);
      expect(result.steps[0].detail).toBe(STATE_DETAIL);
      expect(await prototypeRow()).toMatchObject({ state: 'AKTIVNI', deletedAt: null });
      expect(await listKeys(`${id}/`)).toEqual([]);
      expect((await historyOf(id)).map((e) => [e.action, e.outcome, e.error])).toEqual([
        ['SMAZANI', 'NEUSPECH', result.error],
      ]);
      expect(d.slack.requests).toEqual([]);
      await expectNoEmail(user.email);

      await allowStatements();
      const again = deployResult(await deletePrototype(agent, id));
      expect(again.outcome).toBe('USPECH');
      expect(await prototypeRow()).toMatchObject({ state: 'SMAZANY' });
    });

    it('B09a-6: selhání úložiště má detail kroku o úložišti, ne o databázi', async () => {
      const result = deployResult(await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' }));

      expectSteps(result, DELETE_FLOW.failed);
      expect(result.steps[0]).toEqual({
        name: STEP_DELETE,
        status: 'CHYBA',
        detail: STORAGE_DETAIL,
      });
    });

    it('B09a-6: smazání selže a nezapíše se ani historie: NEUSPECH s varováním, historie beze změny', async () => {
      await refuseStatement('b09a_fail_history', 'HistoryEntry', 'INSERT');

      const result = deployResult(await deletePrototype(agent, id, { simulate: 'CHYBA_MAZANI' }));

      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'SMAZANI',
        warnings: [HISTORY_FAILED],
      });
      expectCzechSentence(result.error);
      expectSteps(result, DELETE_FLOW.failed);
      expect(await historyOf(id)).toEqual([]);
      expect(await prototypeRow()).toMatchObject({ state: 'AKTIVNI' });
      expect(d.slack.requests).toEqual([]);
    });
  });
});

describe('B09a bod 2: částečné selhání mazání prefixu (druhá dávka)', () => {
  let proxy: S3Proxy;
  let d: DeployApp;

  beforeAll(async () => {
    proxy = await startS3Proxy();
    d = await startDeployApp({ S3_ENDPOINT: proxy.endpoint });
  });

  afterAll(async () => {
    await d.close();
    await proxy.close();
  });

  it('B09a-2: první dávka 1000 objektů se smaže, druhá selže: NEUSPECH, prototyp AKTIVNI, zbytek souborů zůstane, opakované smazání projde', async () => {
    const agent = await d.t.loginAs('pdvorak');
    const { id } = await seedPrototype({
      subdomain: 'demo-velky',
      versions: [{ 'index.html': V1 }],
    });
    await putMany(Array.from({ length: 1200 }, (_, i) => `${id}/v1/soubor-${i}.txt`));
    const total = (await listKeys(`${id}/`)).length;
    proxy.failBatchDeletesFrom(proxy.batchDeletes + 2);

    const result = deployResult(await deletePrototype(agent, id).expect(200));

    expect(result).toMatchObject({ outcome: 'NEUSPECH', action: 'SMAZANI' });
    expectSteps(result, DELETE_FLOW.failed);
    expect(result.steps[0].detail).toBe(STORAGE_DETAIL);
    const left = await listKeys(`${id}/`);
    expect(left.length).toBe(total - 1000);
    expect(await testPrisma.prototype.findUniqueOrThrow({ where: { id } })).toMatchObject({
      state: 'AKTIVNI',
    });
    expect((await historyOf(id)).map((e) => [e.action, e.outcome])).toEqual([
      ['SMAZANI', 'NEUSPECH'],
    ]);
    expect(d.slack.requests).toEqual([]);

    proxy.heal();
    const again = deployResult(await deletePrototype(agent, id).expect(200));
    expect(again.outcome).toBe('USPECH');
    expect(await listKeys(`${id}/`)).toEqual([]);
  }, 90000);
});
