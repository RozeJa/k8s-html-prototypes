import type { Response } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { randomUUID } from 'node:crypto';
import { listKeys, testEnv, testPrisma } from './harness';
import { deletePrototype } from './harness/deletion';
import {
  deployResult,
  historyOf,
  hostOf,
  snapshot,
  startDeployApp,
  type DeployApp,
} from './harness/deploy';
import {
  CHANGE_BUSY,
  holdAvailability,
  lockWaiters,
  sleep,
  startSilentServer,
  takeLockElsewhere,
  waitUntil,
  type Hold,
} from './harness/lock';
import { rawRequest, seedPrototype, within } from './harness/prototypes';
import { setCurrentVersion } from './harness/rollback';

const V1 = '<!doctype html><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><h1>Verze 2</h1>\n';
const OTHER = '<!doctype html><h1>Jiný prototyp</h1>\n';
// Long enough for a request that does not wait for the lock.
const NOT_WAITING_MS = 3000;

/** demo-klient (versions 1 and 2) and demo-jiny (versions 1 and 2), version 2 current in both. */
async function seedTwo(): Promise<{ id: string; otherId: string }> {
  const { id } = await seedPrototype({
    subdomain: 'demo-klient',
    versions: [{ 'index.html': V1 }, { 'index.html': V2 }],
  });
  const { id: otherId } = await seedPrototype({
    subdomain: 'demo-jiny',
    versions: [{ 'index.html': OTHER }, { 'index.html': OTHER.replace('Jiný', 'Druhý') }],
  });
  return { id, otherId };
}

const settle = (test: PromiseLike<Response>) => Promise.resolve(test).then((r) => r);

describe('B08a bod 1: horní mez rozpracovaných změn na proces (MAX_PENDING_CHANGES)', () => {
  let d: DeployApp;
  let agent: TestAgent;
  let id: string;
  let otherId: string;
  let hold: Hold | undefined;

  beforeAll(async () => {
    d = await startDeployApp({ MAX_PENDING_CHANGES: '3' });
  });

  afterAll(() => d.close());

  beforeEach(async () => {
    d.slack.requests.length = 0;
    d.slack.respondWith(200);
    agent = await d.t.loginAs('jnovak');
    ({ id, otherId } = await seedTwo());
  });

  afterEach(() => {
    hold?.release();
    hold = undefined;
    jest.restoreAllMocks();
  });

  it('B08a-1: jedna změna drží zámek a dvě čekají (N = 3), další změna dostane hned 503 s hláškou a nic nezmění; čtení i obsluha prototypů dál fungují', async () => {
    hold = holdAvailability(d.t.app, 'demo-klient');
    const holder = settle(setCurrentVersion(agent, id, { versionNumber: 1 }));
    await hold.reached;
    // One after another, so they get the lock in this order.
    const waiting = [settle(setCurrentVersion(agent, id, { versionNumber: 2 }))];
    await waitUntil(async () => (await lockWaiters()) === 1, 'první změna čeká na zámek');
    waiting.push(settle(deletePrototype(agent, id)));
    await waitUntil(async () => (await lockWaiters()) === 2, 'dvě změny čekají na zámek');
    const before = await snapshot();

    const refused = await within(NOT_WAITING_MS, settle(deletePrototype(agent, id)));

    expect(refused.status).toBe(503);
    expect(refused.body).toEqual(CHANGE_BUSY);
    expect(await snapshot()).toEqual(before);
    // The waiting changes must not take the connections reads need.
    const list = await within(NOT_WAITING_MS, settle(agent.get('/api/prototypes')));
    expect(list.status).toBe(200);
    const detail = await within(NOT_WAITING_MS, settle(agent.get(`/api/prototypes/${otherId}`)));
    expect(detail.status).toBe(200);
    expect((await rawRequest(d.t.url, hostOf('demo-jiny'), '/')).status).toBe(200);

    hold.release();
    const responses = [await holder, ...(await Promise.all(waiting))];
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(responses.map((r) => deployResult(r).outcome)).toEqual(['USPECH', 'USPECH', 'USPECH']);
    expect((await historyOf(id)).map((e) => e.action)).toEqual([
      'NAVRAT_VERZE',
      'NAVRAT_VERZE',
      'SMAZANI',
    ]);
  });

  it('B08a-1: mez platí pro všechny prototypy procesu, po doběhnutí změn se místa uvolní', async () => {
    hold = holdAvailability(d.t.app, 'demo-klient');
    const holder = settle(setCurrentVersion(agent, id, { versionNumber: 1 }));
    await hold.reached;
    const waiting = [settle(deletePrototype(agent, id)), settle(deletePrototype(agent, id))];
    await waitUntil(async () => (await lockWaiters()) === 2, 'dvě změny čekají na zámek');

    const refused = await within(
      NOT_WAITING_MS,
      settle(setCurrentVersion(agent, otherId, { versionNumber: 1 })),
    );
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual(CHANGE_BUSY);

    hold.release();
    await holder;
    await Promise.all(waiting);
    const later = await setCurrentVersion(agent, otherId, { versionNumber: 1 });
    expect(later.status).toBe(200);
    expect(deployResult(later).outcome).toBe('USPECH');
  });
});

describe('B08a bod 1: čekání na zámek je omezené (CHANGE_LOCK_TIMEOUT_MS)', () => {
  let d: DeployApp;
  let agent: TestAgent;

  beforeAll(async () => {
    d = await startDeployApp({ CHANGE_LOCK_TIMEOUT_MS: '500' });
  });

  afterAll(() => d.close());

  it('B08a-1: zámek drží jiný proces déle než limit: 503 s hláškou, nic se nezmění, po uvolnění smazání projde', async () => {
    agent = await d.t.loginAs('jnovak');
    const { id } = await seedTwo();
    const keys = await listKeys(`${id}/`);
    const other = await takeLockElsewhere(id);
    try {
      const before = await snapshot();

      const res = await within(5000, settle(deletePrototype(agent, id)));

      expect(res.status).toBe(503);
      expect(res.body).toEqual(CHANGE_BUSY);
      expect(await snapshot()).toEqual(before);
      expect(await listKeys(`${id}/`)).toEqual(keys);
    } finally {
      await other.end();
    }

    const res = await deletePrototype(agent, id);
    expect(res.status).toBe(200);
    expect(deployResult(res).outcome).toBe('USPECH');
  });
});

describe('B08a bod 1 a 6: zamykací spojení na databázi, která neodpoví (connectionTimeoutMillis)', () => {
  it('B08a-1: databáze přijme spojení a mlčí: návrat i smazání vrátí 503 s hláškou do několika sekund, nevisí', async () => {
    const silent = await startSilentServer();
    const db = new URL(testEnv.DATABASE_URL);
    db.host = `127.0.0.1:${silent.port}`;
    const d = await startDeployApp({ DATABASE_URL: db.toString() });
    try {
      const agent = await d.t.loginAs('jnovak');
      const [ret, del] = await within(
        15000,
        Promise.all([
          settle(setCurrentVersion(agent, randomUUID(), { versionNumber: 1 })),
          settle(deletePrototype(agent, randomUUID())),
        ]),
      );
      for (const res of [ret, del]) {
        expect(res.status).toBe(503);
        expect(res.body).toEqual(CHANGE_BUSY);
      }
    } finally {
      await d.close();
      await silent.close();
    }
  }, 30000);
});

describe('B08a bod 6: změny různých prototypů na sebe nečekají', () => {
  let d: DeployApp;
  let agent: TestAgent;
  let hold: Hold | undefined;

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  afterEach(() => {
    hold?.release();
    jest.restoreAllMocks();
  });

  it('B08a-6: návrat demo-klient čeká v testu dostupnosti, návrat i smazání demo-jiny mezitím doběhnou', async () => {
    agent = await d.t.loginAs('jnovak');
    const { id, otherId } = await seedTwo();
    const { id: thirdId } = await seedPrototype({
      subdomain: 'demo-treti',
      versions: [{ 'index.html': V1 }],
    });
    hold = holdAvailability(d.t.app, 'demo-klient');
    const held = settle(setCurrentVersion(agent, id, { versionNumber: 1 }));
    await hold.reached;

    const other = await within(
      NOT_WAITING_MS,
      settle(setCurrentVersion(agent, otherId, { versionNumber: 1 })),
    );
    const deleted = await within(NOT_WAITING_MS, settle(deletePrototype(agent, thirdId)));

    expect(deployResult(other)).toMatchObject({ outcome: 'USPECH', currentVersionNumber: 1 });
    expect(deployResult(deleted)).toMatchObject({ outcome: 'USPECH', action: 'SMAZANI' });
    hold.release();
    expect(deployResult(await held)).toMatchObject({ outcome: 'USPECH', currentVersionNumber: 1 });
  });
});

describe('B08a bod 3: klient odešel během čekání na zámek', () => {
  let d: DeployApp;
  let agent: TestAgent;
  let hold: Hold | undefined;

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  afterEach(() => {
    hold?.release();
    jest.restoreAllMocks();
  });

  it('B08a-3: smazání čeká na zámek a klient spojení zavře: čekání skončí hned a smazání se neprovede ani po uvolnění zámku', async () => {
    agent = await d.t.loginAs('jnovak');
    const { id } = await seedTwo();
    const keys = (await listKeys(`${id}/`)).sort();
    hold = holdAvailability(d.t.app, 'demo-klient');
    const holder = settle(setCurrentVersion(agent, id, { versionNumber: 1 }));
    await hold.reached;
    const gone = deletePrototype(agent, id);
    const goneDone = Promise.resolve(gone).catch(() => undefined);
    await waitUntil(async () => (await lockWaiters()) === 1, 'smazání čeká na zámek');

    gone.abort();

    // The wait ends while the lock is still held, so it holds no connection either.
    await waitUntil(async () => (await lockWaiters()) === 0, 'čekání na zámek skončilo');
    hold.release();
    expect(deployResult(await holder).outcome).toBe('USPECH');
    await goneDone;
    await sleep(500);
    expect(await testPrisma.prototype.findUniqueOrThrow({ where: { id } })).toMatchObject({
      state: 'AKTIVNI',
      deletedAt: null,
    });
    expect((await listKeys(`${id}/`)).sort()).toEqual(keys);
    expect((await historyOf(id)).map((e) => e.action)).toEqual(['NAVRAT_VERZE']);
    expect(d.slack.requests).toHaveLength(1);
  });

  it('B08a-3: návrat, jehož klient odešel, se neprovede: aktuální zůstane verze z návratu, který držel zámek', async () => {
    agent = await d.t.loginAs('jnovak');
    const { id } = await seedTwo();
    hold = holdAvailability(d.t.app, 'demo-klient');
    const holder = settle(setCurrentVersion(agent, id, { versionNumber: 1 }));
    await hold.reached;
    const gone = setCurrentVersion(agent, id, { versionNumber: 2 });
    const goneDone = Promise.resolve(gone).catch(() => undefined);
    await waitUntil(async () => (await lockWaiters()) === 1, 'návrat čeká na zámek');

    gone.abort();
    await waitUntil(async () => (await lockWaiters()) === 0, 'čekání na zámek skončilo');
    hold.release();
    await holder;
    await goneDone;
    await sleep(500);

    const p = await testPrisma.prototype.findUniqueOrThrow({
      where: { id },
      include: { currentVersion: true },
    });
    expect(p.currentVersion?.number).toBe(1);
    expect((await historyOf(id)).map((e) => [e.action, e.versionNumber])).toEqual([
      ['NAVRAT_VERZE', 1],
    ]);
  });
});
