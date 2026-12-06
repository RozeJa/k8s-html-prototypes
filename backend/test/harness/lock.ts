import type { INestApplication } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { createServer, request as httpRequest } from 'node:http';
import { createServer as createNetServer, type AddressInfo, type Socket } from 'node:net';
import { join } from 'node:path';
import { Client } from 'pg';
import { AvailabilityCheck } from '../../src/deploy/availability-check';
import { testPrisma } from './db';
import { testEnv } from './env';

export const CHANGE_BUSY = { message: 'Změnu teď nelze provést, zkuste to znovu.' };

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls `condition` until it holds, fails after `timeoutMs`. */
export async function waitUntil(
  condition: () => Promise<boolean>,
  what: string,
  timeoutMs = 5000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error(`Nenastalo do ${timeoutMs} ms: ${what}`);
    await sleep(50);
  }
}

export interface Hold {
  /** Resolves once a change of the subdomain is in its availability check, holding the lock. */
  reached: Promise<void>;
  release(): void;
}

/**
 * Stops the availability check of `subdomain` in `app` until `release`, so its change holds the
 * prototype lock. The check itself stays real. Restored by `jest.restoreAllMocks()`.
 */
export function holdAvailability(app: INestApplication, subdomain: string): Hold {
  const availability = app.get(AvailabilityCheck, { strict: false });
  const check = availability.check.bind(availability);
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let reach!: () => void;
  const reached = new Promise<void>((resolve) => (reach = resolve));
  jest.spyOn(availability, 'check').mockImplementation(async (sub, sha256) => {
    if (sub === subdomain) {
      reach();
      await released;
    }
    return check(sub, sha256);
  });
  return { reached, release };
}

/** Sessions of this run's database waiting for an advisory lock. */
export async function lockWaiters(): Promise<number> {
  const [{ count }] = await testPrisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) FROM pg_locks
    WHERE locktype = 'advisory' AND NOT granted
      AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
  return Number(count);
}

/** Takes the lock of `prototypeId` the way another pod would, until `end()`. */
export async function takeLockElsewhere(prototypeId: string): Promise<Client> {
  const client = new Client({ connectionString: testEnv.DATABASE_URL });
  await client.connect();
  await client.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [prototypeId]);
  return client;
}

/** A TCP server that accepts connections and never says a word, like an unreachable database. */
export async function startSilentServer(): Promise<{ port: number; close(): Promise<void> }> {
  const sockets = new Set<Socket>();
  const server = createNetServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    port,
    close: () => {
      for (const socket of sockets) socket.destroy();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

export interface GatedServer {
  url: string;
  /** Resolves with the first request's Host header once it arrives. */
  reached: Promise<string | undefined>;
  /** Answers the waiting and all later requests with 200 and `body`. */
  answer(body: string): void;
  close(): Promise<void>;
}

/** Stands in for the public address of prototypes; holds requests until `answer`. */
export async function startGatedServer(): Promise<GatedServer> {
  let reach!: (host: string | undefined) => void;
  const reached = new Promise<string | undefined>((resolve) => (reach = resolve));
  let answer!: (body: string) => void;
  const answered = new Promise<string>((resolve) => (answer = resolve));
  const server = createServer((req, res) => {
    reach(req.headers.host);
    req.resume();
    void answered.then((body) =>
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(body),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    reached,
    answer,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

export interface AppProcess {
  url: string;
  pid: number;
  /** Settles when the process has ended. */
  exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
  output(): string;
  /** Kills the process if it still runs. */
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function healthy(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = httpRequest(`${url}/healthz`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.end();
  });
}

/** The real entry point as a child process, as the container runs it; resolves once it answers. */
export async function startAppProcess(env: NodeJS.ProcessEnv): Promise<AppProcess> {
  const port = await freePort();
  const child = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', 'src/main.ts'], {
    cwd: join(__dirname, '..', '..'),
    env: { ...env, PORT: String(port), NO_COLOR: '1' },
  });
  let output = '';
  child.stdout.on('data', (c: Buffer) => (output += c.toString()));
  child.stderr.on('data', (c: Buffer) => (output += c.toString()));
  let ended = false;
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) =>
    child.on('exit', (code, signal) => {
      ended = true;
      resolve({ code, signal });
    }),
  );
  const url = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (!ended) child.kill('SIGKILL');
    await exited;
  };
  try {
    await waitUntil(
      async () => {
        if (ended) throw new Error(`Aplikace skončila při startu:\n${output}`);
        return healthy(url);
      },
      'aplikace odpovídá na /healthz',
      30000,
    );
  } catch (e) {
    await stop();
    throw e;
  }
  return { url, pid: child.pid!, exited, output: () => output, stop };
}
