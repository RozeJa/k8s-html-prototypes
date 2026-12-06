import type TestAgent from 'supertest/lib/agent';
import { loadConfig } from '../src/config/config';
import { buildZip, listKeys, testEnv, testPrisma, type TestUser } from './harness';
import {
  allowStatements,
  deployResult,
  historyOf,
  hostOf,
  refuseStatement,
  startDeployApp,
  STEP,
  uploadNew,
  userWithMailbox,
  type DeployApp,
} from './harness/deploy';
import { deleteMessagesTo, waitForMessage } from './harness/mailpit';
import { rawRequest } from './harness/prototypes';

const INDEX = '<!doctype html><h1>Verze 1</h1>\n';

describe('B07 doporučení z review kola 2: dvojí chyba u nového prototypu', () => {
  let d: DeployApp;
  let user: TestUser;
  let agent: TestAgent;

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  beforeEach(async () => {
    d.slack.requests.length = 0;
    user = userWithMailbox('b07r2');
    agent = await d.t.loginAs(user);
  });

  afterEach(async () => {
    await allowStatements();
    await deleteMessagesTo(user.email);
  });

  it('B07-r2: záznam verze se nezapíše a nastavení SMAZANY také ne: zapsané soubory se smažou, odpověď nemá aktuální verzi ani adresu', async () => {
    await refuseStatement('b07r2_fail_version', 'Version', 'INSERT');
    await refuseStatement('b07r2_fail_deleted', 'Prototype', 'UPDATE', `NEW.state = 'SMAZANY'`);

    const res = await uploadNew(agent, 'demo-novy', {
      archive: buildZip({ 'index.html': INDEX, 'app.js': 'console.log(1);\n' }),
    });

    expect(res.status).toBe(200);
    const result = deployResult(res);
    expect(result).toMatchObject({
      outcome: 'NEUSPECH',
      action: 'NOVY_PROTOTYP',
      versionNumber: 1,
      currentVersionNumber: null,
      url: null,
    });
    expect(result.error).toMatch(/obnov/i);
    expect(result.steps.map((s) => [s.name, s.status])).toEqual([
      [STEP.check, 'OK'],
      [STEP.save, 'CHYBA'],
      [STEP.restore, 'CHYBA'],
      [STEP.email, 'OK'],
    ]);
    const id = result.prototypeId;
    // The version was never founded, nothing serves its files, so they go.
    expect(await listKeys(`${id}/`)).toEqual([]);
    expect(await testPrisma.version.count({ where: { prototypeId: id } })).toBe(0);
    expect(await testPrisma.prototype.findUniqueOrThrow({ where: { id } })).toMatchObject({
      state: 'AKTIVNI',
      currentVersionId: null,
    });
    expect((await rawRequest(d.t.url, hostOf('demo-novy'), '/')).status).toBe(404);
    expect((await historyOf(id)).map((e) => [e.action, e.outcome, e.error])).toEqual([
      ['NOVY_PROTOTYP', 'NEUSPECH', result.error],
    ]);
    expect((await waitForMessage(user.email)).Text).toContain(result.error!);
    expect(d.slack.requests).toEqual([]);
  });
});

describe('B07 doporučení z review kola 2: UPLOAD_REQUEST_TIMEOUT_MS pod 60 s Node nepoužije', () => {
  it.each(['1', '30000', '59999'])(
    'B07-r2: hodnota %s se odmítne a proměnná se pojmenuje',
    (value) => {
      expect(() => loadConfig({ ...testEnv, UPLOAD_REQUEST_TIMEOUT_MS: value })).toThrow(
        /UPLOAD_REQUEST_TIMEOUT_MS/,
      );
    },
  );

  it.each([
    ['0', 0],
    ['60000', 60000],
  ])('B07-r2: hodnota %s platí', (value, expected) => {
    expect(
      loadConfig({ ...testEnv, UPLOAD_REQUEST_TIMEOUT_MS: value }).uploadRequestTimeoutMs,
    ).toBe(expected);
  });
});

describe('B08a: konfigurace zámku změn', () => {
  it('výchozí hodnoty: nejvýš 10 rozpracovaných změn na proces, čekání na zámek nejvýš 5 minut', () => {
    const config = loadConfig(testEnv);
    expect(config.maxPendingChanges).toBe(10);
    expect(config.changeLockTimeoutMs).toBe(300_000);
  });

  it('nastavené hodnoty platí, CHANGE_LOCK_TIMEOUT_MS 0 = bez limitu', () => {
    const config = loadConfig({
      ...testEnv,
      MAX_PENDING_CHANGES: '3',
      CHANGE_LOCK_TIMEOUT_MS: '0',
    });
    expect(config.maxPendingChanges).toBe(3);
    expect(config.changeLockTimeoutMs).toBe(0);
  });

  it.each([
    ['MAX_PENDING_CHANGES', '0'],
    ['MAX_PENDING_CHANGES', 'deset'],
    ['CHANGE_LOCK_TIMEOUT_MS', '5m'],
  ])('neplatná hodnota %s=%s se odmítne a proměnná se pojmenuje', (name, value) => {
    expect(() => loadConfig({ ...testEnv, [name]: value })).toThrow(new RegExp(name));
  });
});
