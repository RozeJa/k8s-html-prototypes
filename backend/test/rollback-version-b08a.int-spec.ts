import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import type TestAgent from 'supertest/lib/agent';
import { AvailabilityCheck } from '../src/deploy/availability-check';
import { testBucket, testPrisma, testS3, type TestUser } from './harness';
import { deletePrototype } from './harness/deletion';
import {
  allowStatements,
  deployResult,
  expectSteps,
  historyOf,
  hostOf,
  refuseStatement,
  snapshot,
  startDeployApp,
  STEP,
  urlOf,
  userWithMailbox,
  type DeployApp,
} from './harness/deploy';
import { CHANGE_BUSY } from './harness/lock';
import { deleteMessagesTo, waitForMessage } from './harness/mailpit';
import { rawRequest, seedPrototype } from './harness/prototypes';
import {
  expectCzechSentence,
  expectUserMessage,
  ROLLBACK_FLOW,
  SET_STEP,
  setCurrentVersion,
} from './harness/rollback';

const V1 = '<!doctype html><h1>Verze 1</h1>\n';
const V2 = '<!doctype html><h1>Verze 2</h1>\n';
const V3 = '<!doctype html><h1>Verze 3</h1>\n';

const renamed: { table: string; column: string }[] = [];

/** A real database failing every statement that reads `column` of `table`. */
async function breakColumn(table: string, column: string): Promise<void> {
  await testPrisma.$executeRawUnsafe(
    `ALTER TABLE "${table}" RENAME COLUMN "${column}" TO "${column}_b08a"`,
  );
  renamed.push({ table, column });
}

async function restoreColumns(): Promise<void> {
  for (const { table, column } of renamed.splice(0))
    await testPrisma.$executeRawUnsafe(
      `ALTER TABLE "${table}" RENAME COLUMN "${column}_b08a" TO "${column}"`,
    );
}

describe('B08a: návrat na verzi, doladění po review', () => {
  let d: DeployApp;
  let user: TestUser;
  let agent: TestAgent;
  let id: string;

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  // Versions 1 to 3, version 3 current.
  beforeEach(async () => {
    d.slack.requests.length = 0;
    d.slack.respondWith(200);
    user = userWithMailbox('b08a', 'pdvorak', 'Petra Dvořáková');
    agent = await d.t.loginAs(user);
    ({ id } = await seedPrototype({
      subdomain: 'demo-klient',
      versions: [{ 'index.html': V1 }, { 'index.html': V2 }, { 'index.html': V3 }],
    }));
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await allowStatements();
    await restoreColumns();
    await deleteMessagesTo(user.email);
  });

  const served = () => rawRequest(d.t.url, hostOf('demo-klient'), '/');

  async function currentVersionNumber(): Promise<number | null> {
    const p = await testPrisma.prototype.findUniqueOrThrow({
      where: { id },
      include: { currentVersion: true },
    });
    return p.currentVersion?.number ?? null;
  }

  async function versionId(number: number): Promise<string> {
    const v = await testPrisma.version.findUniqueOrThrow({
      where: { prototypeId_number: { prototypeId: id, number } },
    });
    return v.id;
  }

  describe('bod 4: selže i obnovení, odpověď hlásí skutečný stav ukazatele', () => {
    it('B08a-4: test dostupnosti selže a vrácení ukazatele na verzi 3 také: odpověď má aktuální 1 a adresu, subdoména obsluhuje verzi 1', async () => {
      const v3 = await versionId(3);
      await refuseStatement(
        'b08a_fail_restore',
        'Prototype',
        'UPDATE',
        `NEW."currentVersionId" = '${v3}' AND OLD."currentVersionId" IS DISTINCT FROM NEW."currentVersionId"`,
      );

      const res = await setCurrentVersion(agent, id, {
        versionNumber: 1,
        simulate: 'NEDOSTUPNOST',
      });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'NAVRAT_VERZE',
        versionNumber: 1,
        currentVersionNumber: 1,
        url: urlOf('demo-klient'),
      });
      expect(result.error).toMatch(/obnov/i);
      expectCzechSentence(result.error);
      expect(result.steps.find((s) => s.name === STEP.restore)?.status).toBe('CHYBA');
      expect(await currentVersionNumber()).toBe(1);
      expect((await served()).text).toBe(V1);
      expect((await historyOf(id)).map((e) => [e.action, e.outcome, e.error])).toEqual([
        ['NAVRAT_VERZE', 'NEUSPECH', result.error],
      ]);
      expect((await waitForMessage(user.email)).Text).toContain(result.error!);
      expect(d.slack.requests).toEqual([]);
    });

    it('B08a-4: změna ukazatele selže (CHYBA_ZAPISU) a obnovení také: ukazatel se nehnul, odpověď má aktuální 3', async () => {
      await refuseStatement('b08a_fail_pointer', 'Prototype', 'UPDATE');

      const res = await setCurrentVersion(agent, id, {
        versionNumber: 1,
        simulate: 'CHYBA_ZAPISU',
      });

      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        versionNumber: 1,
        currentVersionNumber: 3,
        url: urlOf('demo-klient'),
      });
      expect(result.error).toMatch(/obnov/i);
      expect(await currentVersionNumber()).toBe(3);
      expect((await served()).text).toBe(V3);
    });
  });

  describe('bod 5: databáze selže při hledání prototypu nebo verze: 503 s hláškou o změně', () => {
    it('B08a-5: čtení verze selže (findVersion): 503 „Změnu teď nelze provést…“, nic se nezmění', async () => {
      const before = await snapshot();
      // The prototype lookup reads only the number of its current version, the version lookup more.
      await breakColumn('Version', 'description');

      const res = await setCurrentVersion(agent, id, { versionNumber: 1 });

      await restoreColumns();
      expect(res.status).toBe(503);
      expect(res.body).toEqual(CHANGE_BUSY);
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
    });

    it.each([
      ['návrat', (a: TestAgent, pid: string) => setCurrentVersion(a, pid, { versionNumber: 1 })],
      ['smazání', (a: TestAgent, pid: string) => deletePrototype(a, pid)],
    ])(
      'B08a-5, B09a-5: čtení prototypu selže při akci %s: 503 s hláškou o změně, ne o kontrole',
      async (_name, send) => {
        const before = await snapshot();
        await breakColumn('Prototype', 'createdBy');

        const res = await send(agent, id);

        await restoreColumns();
        expect(res.status).toBe(503);
        expect(res.body).toEqual(CHANGE_BUSY);
        expect(await snapshot()).toEqual(before);
      },
    );
  });

  describe('bod 6: index.html vybrané verze nejde přečíst', () => {
    it('B08a-6: v úložišti chybí index.html verze 1: NEUSPECH bez testu dostupnosti, aktuální zůstane verze 3, historie a e-mail', async () => {
      await testS3.send(
        new DeleteObjectCommand({ Bucket: testBucket, Key: `${id}/v1/index.html` }),
      );
      const availability = jest.spyOn(d.t.app.get(AvailabilityCheck, { strict: false }), 'check');

      const res = await setCurrentVersion(agent, id, { versionNumber: 1 });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'NAVRAT_VERZE',
        versionNumber: 1,
        currentVersionNumber: 3,
        url: urlOf('demo-klient'),
        warnings: [],
      });
      expectSteps(result, ROLLBACK_FLOW.unavailable);
      expect(result.steps.find((s) => s.name === STEP.test)?.detail).toContain('index.html');
      expect(result.error).toContain('index.html');
      expectCzechSentence(result.error);
      expect(availability).not.toHaveBeenCalled();
      expect(await currentVersionNumber()).toBe(3);
      expect((await served()).text).toBe(V3);
      expect((await historyOf(id))[0]).toMatchObject({
        action: 'NAVRAT_VERZE',
        versionNumber: 1,
        outcome: 'NEUSPECH',
        error: result.error,
      });
      expect((await waitForMessage(user.email)).Text).toContain(result.error!);
      expect(d.slack.requests).toEqual([]);
    });
  });

  describe('bod 7: číslo verze mimo bezpečný rozsah celých čísel', () => {
    it.each([
      ['1e300', 1e300],
      ['2^53', 2 ** 53],
    ])(
      'B08a-7: versionNumber %s vrátí 400 s hláškou o čísle verze, ne 404 s „1e+300“',
      async (_n, versionNumber) => {
        const before = await snapshot();
        const message = expectUserMessage(
          await setCurrentVersion(agent, id, { versionNumber }),
          400,
        );
        expect(message).toBe('Číslo verze musí být celé číslo od 1.');
        expect(await snapshot()).toEqual(before);
      },
    );

    it('B08a-7: největší bezpečné celé číslo je 404 a hláška ho uvádí celými číslicemi', async () => {
      const message = expectUserMessage(
        await setCurrentVersion(agent, id, { versionNumber: Number.MAX_SAFE_INTEGER }),
        404,
      );
      expect(message).toBe('Verze 9007199254740991 neexistuje.');
    });
  });

  it('kontrola cesty: úspěšný návrat má kroky BPMN beze změny', async () => {
    const result = deployResult(await setCurrentVersion(agent, id, { versionNumber: 1 }));
    expectSteps(result, ROLLBACK_FLOW.success);
    expect(result.steps[0]).toEqual({ name: SET_STEP, status: 'OK', detail: 'Verze 1' });
  });
});
