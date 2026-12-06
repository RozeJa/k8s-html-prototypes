import { watch } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Response, Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { DeployResult, StepName } from '../../src/api/api.types';
import type { CheckError } from '../../src/checks/check-error';
import { createTestApp, type TestApp } from './app';
import type { TestUser } from './auth';
import { testPrisma } from './db';
import { uniqueRecipient } from './mailpit';
import { listKeys } from './s3';
import { startSlackStub, type SlackStub } from './slack-stub';

export const DOMAIN = 'proto.localhost';
export const urlOf = (subdomain: string) => `https://${subdomain}.${DOMAIN}/`;
export const hostOf = (subdomain: string) => `${subdomain}.${DOMAIN}`;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const STEP = {
  check: 'Zkontrolovat archiv a subdoménu',
  save: 'Uložit archiv jako novou verzi',
  test: 'Otestovat dostupnost na subdoméně',
  restore: 'Obnovit předchozí stav a zapsat chybu do historie',
  email: 'Poslat e-mail o chybě autorovi změny',
  history: 'Zapsat změnu do historie nasazení',
  slack: 'Odeslat notifikaci do Slacku',
} as const satisfies Record<string, StepName>;

type StepRow = [StepName, 'OK' | 'CHYBA'];

/** Paths of the BPMN model through an upload, as `[name, status]` in the order they ran. */
export const FLOW = {
  success: [
    [STEP.check, 'OK'],
    [STEP.save, 'OK'],
    [STEP.test, 'OK'],
    [STEP.history, 'OK'],
    [STEP.slack, 'OK'],
  ],
  unavailable: [
    [STEP.check, 'OK'],
    [STEP.save, 'OK'],
    [STEP.test, 'CHYBA'],
    [STEP.restore, 'OK'],
    [STEP.email, 'OK'],
  ],
  // SVC-02: a failed write counts as a failed test, SVC-05 is not called.
  writeFailed: [
    [STEP.check, 'OK'],
    [STEP.save, 'CHYBA'],
    [STEP.restore, 'OK'],
    [STEP.email, 'OK'],
  ],
} satisfies Record<string, StepRow[]>;

/** Steps as `[name, status]`; every failed step has to say why. */
export function expectSteps(result: DeployResult, expected: StepRow[]): void {
  expect(result.steps.map((s) => [s.name, s.status])).toEqual(expected);
  for (const step of result.steps)
    if (step.status === 'CHYBA') expect(step.detail?.trim()).toBeTruthy();
}

export interface UploadFields {
  archive?: Buffer;
  filename?: string;
  description?: string;
  simulate?: string;
  /** Extra form fields sent as they are. */
  fields?: Record<string, string>;
}

function multipart(req: Test, upload: UploadFields): Test {
  req.set('X-Portal-Request', '1');
  const fields = { ...upload.fields };
  if (upload.description !== undefined) fields.description = upload.description;
  if (upload.simulate !== undefined) fields.simulate = upload.simulate;
  for (const [name, value] of Object.entries(fields)) req.field(name, value);
  if (upload.archive) req.attach('archive', upload.archive, upload.filename ?? 'archiv.zip');
  return req;
}

/** `POST /api/prototypes` as the upload form sends it. */
export function uploadNew(
  agent: TestAgent,
  subdomain: string | undefined,
  upload: UploadFields,
): Test {
  const fields = subdomain === undefined ? upload.fields : { subdomain, ...upload.fields };
  return multipart(agent.post('/api/prototypes'), { ...upload, fields });
}

/** `POST /api/prototypes/:id/versions` as the new version form sends it. */
export function uploadVersion(agent: TestAgent, prototypeId: string, upload: UploadFields): Test {
  return multipart(agent.post(`/api/prototypes/${prototypeId}/versions`), upload);
}

export const deployResult = (res: Response) => res.body as DeployResult;
export const checkErrors = (res: Response) => (res.body as { errors: CheckError[] }).errors;

/** Everything a deploy may change, to compare before and after a request that must change nothing. */
export async function snapshot() {
  const [prototypes, versions, history, keys] = await Promise.all([
    testPrisma.prototype.findMany({ orderBy: { id: 'asc' } }),
    testPrisma.version.findMany({ orderBy: { id: 'asc' } }),
    testPrisma.historyEntry.findMany({ orderBy: { id: 'asc' } }),
    listKeys(),
  ]);
  return { prototypes, versions, history, keys: keys.sort() };
}

export async function historyOf(prototypeId: string) {
  return testPrisma.historyEntry.findMany({ where: { prototypeId }, orderBy: { time: 'asc' } });
}

/** Files created in `dir` while watching, by name. */
export function watchDir(dir: string): { created: Set<string>; close(): void } {
  const created = new Set<string>();
  const watcher = watch(dir, (event, name) => {
    if (event === 'rename' && name) created.add(name);
  });
  return { created, close: () => watcher.close() };
}

/** The temp file may be removed right after the response, so wait a little. */
export async function expectDirEmpty(dir: string, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let left = await readdir(dir);
  while (left.length && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    left = await readdir(dir);
  }
  expect(left).toEqual([]);
}

export interface DeployApp {
  t: TestApp;
  slack: SlackStub;
  /** TMP_DIR of the app, empty between requests. */
  tmpDir: string;
  close(): Promise<void>;
}

/**
 * The app with Slack going to a stub, uploads going to a temp dir of its own and simulations on
 * unless `env` says otherwise. The configuration is read while the app is built, so the
 * environment is restored right after and other apps of the same file do not inherit it.
 */
export async function startDeployApp(env: Record<string, string> = {}): Promise<DeployApp> {
  const slack = await startSlackStub();
  const tmpDir = await mkdtemp(join(tmpdir(), 'b07-upload-'));
  const overrides: Record<string, string> = {
    SLACK_WEBHOOK_URL: slack.url,
    TMP_DIR: tmpDir,
    DEMO_FAULTS: 'true',
    NOTIFICATION_TIMEOUT_MS: '1000',
    ...env,
  };
  const previous = Object.fromEntries(Object.keys(overrides).map((k) => [k, process.env[k]]));
  Object.assign(process.env, overrides);
  let t: TestApp;
  try {
    t = await createTestApp();
  } finally {
    for (const [name, value] of Object.entries(previous))
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  }
  return {
    t,
    slack,
    tmpDir,
    close: async () => {
      await t.close();
      await slack.close();
      await rm(tmpDir, { recursive: true, force: true });
    },
  };
}

/** A user whose e-mail goes to a Mailpit address of this test only. */
export function userWithMailbox(tag: string, login = 'jnovak', name = 'Jan Novák'): TestUser {
  return { login, name, email: uniqueRecipient(tag) };
}

export interface HttpRequestRecord {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
}

export interface HttpStub {
  url: string;
  requests: HttpRequestRecord[];
  /** Answer of the next requests, `hang` = never answer. */
  respondWith(answer: { status: number; body: string } | 'hang'): void;
  close(): Promise<void>;
}

/** A plain HTTP server standing in for the outside world (public address of a prototype, K8s API). */
export async function startHttpStub(): Promise<HttpStub> {
  const requests: HttpRequestRecord[] = [];
  let answer: { status: number; body: string } | 'hang' = { status: 200, body: 'ok' };
  const server: Server = createServer((req, res) => {
    requests.push({ method: req.method ?? '', path: req.url ?? '', headers: req.headers });
    req.resume();
    if (answer === 'hang') return;
    res.writeHead(answer.status, { 'Content-Type': 'text/html; charset=utf-8' }).end(answer.body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    respondWith: (next) => (answer = next),
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

const refusals: { name: string; table: string }[] = [];

/**
 * A real database refusing `event` on `table` where `when` holds, as when the table is unavailable.
 * The error message contains `name`. Undone by `allowStatements`.
 */
export async function refuseStatement(
  name: string,
  table: string,
  event: 'INSERT' | 'UPDATE' | 'DELETE',
  when = 'true',
): Promise<void> {
  await testPrisma.$executeRawUnsafe(`CREATE FUNCTION ${name}() RETURNS trigger
    LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${name}: odmítnuto'; END $$`);
  refusals.push({ name, table });
  await testPrisma.$executeRawUnsafe(`CREATE TRIGGER ${name} BEFORE ${event} ON "${table}"
    FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION ${name}()`);
}

export async function allowStatements(): Promise<void> {
  for (const { name, table } of refusals.splice(0)) {
    await testPrisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${name} ON "${table}"`);
    await testPrisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${name}()`);
  }
}
