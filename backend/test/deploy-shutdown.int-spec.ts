import request from 'supertest';
import { portalHost, testEnv, testPrisma } from './harness';
import { deletePrototype } from './harness/deletion';
import { deployResult, historyOf, hostOf } from './harness/deploy';
import {
  CHANGE_BUSY,
  sleep,
  startAppProcess,
  startGatedServer,
  type AppProcess,
  type GatedServer,
} from './harness/lock';
import { seedPrototype, within } from './harness/prototypes';
import { setCurrentVersion } from './harness/rollback';
import { startSlackStub, type SlackStub } from './harness/slack-stub';

const V1 = '<!doctype html><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><h1>Verze 2</h1>\n';

// Rolling update: Kubernetes sends SIGTERM and waits terminationGracePeriodSeconds before SIGKILL.
describe('B08a bod 2: šetrné ukončení na SIGTERM', () => {
  let app: AppProcess | undefined;
  let gateway: GatedServer;
  let slack: SlackStub;

  beforeEach(async () => {
    gateway = await startGatedServer();
    slack = await startSlackStub();
  });

  afterEach(async () => {
    gateway.answer(V1);
    await app?.stop();
    await gateway.close();
    await slack.close();
  });

  it('B08a-2: SIGTERM během testu dostupnosti návratu: návrat doběhne, zapíše se do historie a do Slacku, nová změna dostane 503, pak proces skončí', async () => {
    const { id } = await seedPrototype({
      subdomain: 'demo-klient',
      versions: [{ 'index.html': V1 }, { 'index.html': V2 }],
    });
    const { id: otherId } = await seedPrototype({
      subdomain: 'demo-jiny',
      versions: [{ 'index.html': V1 }],
    });
    app = await startAppProcess({
      ...process.env,
      ...testEnv,
      SLACK_WEBHOOK_URL: slack.url,
      AVAILABILITY_CHECK_BASE_URL: gateway.url,
      NOTIFICATION_TIMEOUT_MS: '2000',
    });
    const agent = request.agent(app.url).host(portalHost);
    await agent.get('/auth/dev-login').query({ login: 'jnovak', name: 'Jan Novák' }).expect(302);

    const change = Promise.resolve(setCurrentVersion(agent, id, { versionNumber: 1 })).then(
      (r) => r,
    );
    expect(await within(10000, gateway.reached)).toBe(hostOf('demo-klient'));

    process.kill(app.pid, 'SIGTERM');
    await sleep(500);

    const refused = await within(5000, Promise.resolve(deletePrototype(agent, otherId)));
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual(CHANGE_BUSY);
    // Reads go on until the running change is over.
    expect((await within(5000, Promise.resolve(agent.get('/api/prototypes')))).status).toBe(200);

    gateway.answer(V1);
    const res = await within(10000, change);
    expect(res.status).toBe(200);
    expect(deployResult(res)).toMatchObject({
      outcome: 'USPECH',
      action: 'NAVRAT_VERZE',
      currentVersionNumber: 1,
    });
    await within(10000, app.exited);

    const p = await testPrisma.prototype.findUniqueOrThrow({
      where: { id },
      include: { currentVersion: true },
    });
    expect(p.currentVersion?.number).toBe(1);
    expect((await historyOf(id)).map((e) => [e.action, e.versionNumber, e.outcome])).toEqual([
      ['NAVRAT_VERZE', 1, 'USPECH'],
    ]);
    expect(slack.texts()).toHaveLength(1);
    expect(await testPrisma.prototype.findUniqueOrThrow({ where: { id: otherId } })).toMatchObject({
      state: 'AKTIVNI',
    });
    expect(await historyOf(otherId)).toEqual([]);
  }, 60000);

  it('B08a-2: SIGTERM bez rozběhnuté změny: proces skončí hned', async () => {
    app = await startAppProcess({ ...process.env, ...testEnv });
    const started = Date.now();

    process.kill(app.pid, 'SIGTERM');

    await within(5000, app.exited);
    expect(Date.now() - started).toBeLessThan(5000);
  }, 60000);
});
