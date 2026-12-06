import type { Response } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { AvailabilityCheck } from '../src/deploy/availability-check';
import { buildZip, testPrisma } from './harness';
import {
  deployResult,
  historyOf,
  hostOf,
  startDeployApp,
  uploadVersion,
  type DeployApp,
} from './harness/deploy';
import { rawRequest, seedPrototype } from './harness/prototypes';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// Long enough for the other request to finish when nothing makes it wait.
const WAIT_FOR_OTHER_MS = 3000;
const INDEX = {
  3: '<!doctype html><h1>Verze 3</h1>\n',
  4: '<!doctype html><h1>Verze 4</h1>\n',
} as Record<number, string>;

describe('B08 zámek změn prototypu: souběh dvou nahrání verzí téhož prototypu (Q-B08-1)', () => {
  let d: DeployApp;
  let agent: TestAgent;
  let id: string;

  beforeAll(async () => {
    d = await startDeployApp();
  });

  afterAll(() => d.close());

  beforeEach(async () => {
    d.slack.respondWith(200);
    agent = await d.t.loginAs('jnovak');
    ({ id } = await seedPrototype({
      subdomain: 'demo-klient',
      versions: [{ 'index.html': 'v1' }, { 'index.html': 'v2' }],
    }));
  });

  afterEach(() => jest.restoreAllMocks());

  it('druhé nahrání přijde během testu dostupnosti prvního: obě USPECH, aktuální je verze z později zapsaného záznamu historie', async () => {
    const availability = d.t.app.get(AvailabilityCheck, { strict: false });
    const check = availability.check.bind(availability);
    let second: Promise<Response> | undefined;
    jest.spyOn(availability, 'check').mockImplementation(async (subdomain, sha256) => {
      if (!second) {
        second = uploadVersion(agent, id, {
          archive: buildZip({ 'index.html': INDEX[4] }),
        }).then((r) => r);
        // An upload that waits for the first one must not block it forever.
        await Promise.race([second, sleep(WAIT_FOR_OTHER_MS)]);
      }
      return check(subdomain, sha256);
    });

    const first = await uploadVersion(agent, id, { archive: buildZip({ 'index.html': INDEX[3] }) });

    expect(second).toBeDefined();
    const responses = [first, await second!];
    // Without the lock the second upload makes version 4 current while the first one is tested,
    // the first test sees version 4 and SVC-06 points the subdomain back at version 2.
    expect(responses.map((r) => [r.status, deployResult(r).outcome])).toEqual([
      [200, 'USPECH'],
      [200, 'USPECH'],
    ]);
    expect(responses.map((r) => deployResult(r).versionNumber).sort()).toEqual([3, 4]);
    const uploads = (await historyOf(id)).filter((e) => e.action === 'NOVA_VERZE');
    expect(uploads.map((e) => e.outcome)).toEqual(['USPECH', 'USPECH']);
    const last = uploads[1].versionNumber!;
    const p = await testPrisma.prototype.findUniqueOrThrow({
      where: { id },
      include: { currentVersion: true, versions: { orderBy: { number: 'asc' } } },
    });
    expect(p.currentVersion?.number).toBe(last);
    expect(p.versions.map((v) => v.number)).toEqual([1, 2, 3, 4]);
    expect((await rawRequest(d.t.url, hostOf('demo-klient'), '/')).text).toBe(INDEX[last]);
  });
});
