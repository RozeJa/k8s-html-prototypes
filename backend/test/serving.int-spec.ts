import type { Server } from 'node:http';
import { connect, type Socket } from 'node:net';
import { type AppConfig, loadConfig } from '../src/config/config';
import { APP_CONFIG } from '../src/config/config.module';
import { FaultService } from '../src/faults/fault.service';
import { READ_MAX_SOCKETS, StorageService, type StoredFile } from '../src/storage/storage.service';
import { createTestApp, putObject, testEnv, testPrisma, type TestApp } from './harness';
import { captureLogs } from './harness/logs';
import {
  bytesOf,
  putTyped,
  rawRequest,
  seedPrototype,
  within,
  type Files,
} from './harness/prototypes';

const domain = 'proto.localhost';
const host = `demo-klient.${domain}`;

// A few bytes of every value, so a re-encoding or text conversion would change them.
const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x80, 0x0d,
]);
const files: Files = {
  'index.html': '<!doctype html><title>Demo klient</title><h1>Ahoj</h1>\n',
  'styles.css': 'body { color: #123456; }\n',
  'docs/index.html': '<h1>Dokumentace</h1>\n',
  'app.js': 'console.log("Žluťoučký kůň");\r\nexport const x = 1;\n',
  'data.json': '﻿{ "jméno": "Kůň",\n   "počet": 3 }\r\n',
  'img/logo.png': png,
  'máj soubor.txt': 'diakritika a mezera\n',
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A promise resolved after `n` calls of the returned function. */
function countdown(n: number): [Promise<void>, () => void] {
  let tick!: () => void;
  const done = new Promise<void>((resolve) => {
    tick = () => {
      if (--n === 0) resolve();
    };
  });
  return [done, tick];
}

/** Sends a GET and closes the connection once `leave` resolves, without reading the answer. */
function sendAndLeave(baseUrl: string, host: string, path: string, leave: Promise<void>) {
  const { hostname, port } = new URL(baseUrl);
  return new Promise<void>((resolve) => {
    const socket = connect(Number(port), hostname, () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
      void leave.then(() => socket.destroy());
    });
    socket.on('error', () => undefined);
    socket.on('close', () => resolve());
  });
}

/** Opens a connection, sends a GET and never reads, as a stalled visitor; `destroy()` after use. */
function sendAndStall(baseUrl: string, host: string, path: string): Socket {
  const { hostname, port } = new URL(baseUrl);
  const socket = connect(Number(port), hostname, () => {
    socket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
  });
  socket.pause();
  socket.on('error', () => undefined);
  return socket;
}

/** Sends a GET, reads the first chunk of the answer and closes the connection. */
function readFirstChunkAndLeave(baseUrl: string, host: string, path: string): Promise<void> {
  const { hostname, port } = new URL(baseUrl);
  return new Promise((resolve) => {
    const socket = connect(Number(port), hostname, () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
    });
    socket.once('data', () => socket.destroy());
    socket.on('error', () => undefined);
    socket.on('close', () => resolve());
  });
}

/** Sends a GET and reads the body slowly, pausing `pauseMs` after every `step` bytes. */
function readSlowly(baseUrl: string, host: string, path: string, step: number, pauseMs: number) {
  const { hostname, port } = new URL(baseUrl);
  return new Promise<number>((resolve, reject) => {
    let received = 0;
    let next = step;
    const socket = connect(Number(port), hostname, () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`);
    });
    socket.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received < next) return;
      next += step;
      socket.pause();
      setTimeout(() => socket.resume(), pauseMs);
    });
    socket.on('error', reject);
    socket.on('close', () => resolve(received));
  });
}

/** Resolves once `predicate` holds, fails after `ms`. */
async function until(ms: number, predicate: () => boolean): Promise<void> {
  const deadline = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`podmínka nesplněna do ${ms} ms`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('B04: obsluha prototypů (FR-09)', () => {
  let t: TestApp;
  let demo: { id: string };

  const get = (path: string, onHost = host, method = 'GET') =>
    rawRequest(t.url, onHost, path, method);

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    demo = await seedPrototype({ subdomain: 'demo-klient', versions: [files] });
  });

  describe('B04-AK1, AK-19: anonymní návštěvník', () => {
    it('AK-19: /styles.css dostane bez přihlášení', async () => {
      const res = await get('/styles.css');

      expect(res.status).toBe(200);
      expect(res.text).toBe(files['styles.css']);
      expect(res.headers['content-type']).toMatch(/^text\/css/);
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('AK-19: /docs/ vrátí docs/index.html', async () => {
      const res = await get('/docs/');

      expect(res.status).toBe(200);
      expect(res.text).toBe(files['docs/index.html']);
      expect(res.headers['content-type']).toMatch(/^text\/html/);
    });

    it('AK-19: /neexistuje.css vrátí 404', async () => {
      expect((await get('/neexistuje.css')).status).toBe(404);
    });

    it.each(['/', '/styles.css'])(
      'AK-19: víceúrovňový host a.demo-klient.<doména> vrátí 404 (%s)',
      async (path) => {
        const res = await get(path, `a.demo-klient.${domain}`);

        expect(res.status).toBe(404);
        expect(res.text).not.toContain(files['styles.css']);
      },
    );
  });

  describe('FR-09: cesta na objekt aktuální verze', () => {
    it('/ vrátí index.html', async () => {
      const res = await get('/');

      expect(res.status).toBe(200);
      expect(res.text).toBe(files['index.html']);
      expect(res.headers['content-type']).toMatch(/^text\/html/);
    });

    // Q-B04-1: a folder without the trailing slash is not redirected.
    it('/docs bez lomítka vrátí 404', async () => {
      expect((await get('/docs')).status).toBe(404);
    });

    it('vnořený binární soubor vrátí bajty beze změny', async () => {
      const res = await get('/img/logo.png');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(Buffer.from(png));
      expect(res.headers['content-type']).toBe('image/png');
    });

    it('cesta se dekóduje (diakritika a mezera)', async () => {
      const res = await get('/m%C3%A1j%20soubor.txt');

      expect(res.status).toBe(200);
      expect(res.text).toBe(files['máj soubor.txt']);
    });

    it('query string se ignoruje', async () => {
      const res = await get('/styles.css?v=3');

      expect(res.status).toBe(200);
      expect(res.text).toBe(files['styles.css']);
    });

    it('vrací aktuální verzi, ne poslední nahranou', async () => {
      await seedPrototype({
        subdomain: 'demo-starsi',
        versions: [{ 'index.html': 'verze 1' }, { 'index.html': 'verze 2' }],
        current: 1,
      });

      const res = await get('/', `demo-starsi.${domain}`);

      expect(res.status).toBe(200);
      expect(res.text).toBe('verze 1');
    });

    it('soubor jiné než aktuální verze nevrátí', async () => {
      await seedPrototype({
        subdomain: 'demo-starsi',
        versions: [{ 'index.html': 'verze 1' }, { 'index.html': 'verze 2', 'jen-v2.css': 'x' }],
        current: 1,
      });

      expect((await get('/jen-v2.css', `demo-starsi.${domain}`)).status).toBe(404);
    });
  });

  describe('B04-AK2, AK-28 (čtecí část): obsah beze změny s typem podle přípony', () => {
    it.each([
      ['/app.js', 'app.js', /^(text|application)\/javascript/],
      ['/data.json', 'data.json', /^application\/json/],
    ])('AK-28: %s', async (path, file, type) => {
      const res = await get(path);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(bytesOf(files[file]));
      expect(res.headers['content-type']).toMatch(type);
      expect(res.headers['content-length']).toBe(String(bytesOf(files[file]).length));
    });

    it('AK-28: soubory zapsané přes StorageService obsluha vrátí beze změny s typem podle přípony', async () => {
      const storage = t.app.get(StorageService, { strict: false });
      const { id } = await seedPrototype({ subdomain: 'demo-zapis' });
      const written: Files = {
        'index.html': files['index.html'],
        'app.js': files['app.js'],
        'data.json': files['data.json'],
      };
      await storage.writeFiles(
        { prototypeId: id, versionNumber: 1 },
        Object.entries(written).map(([path, body]) => ({ path, body })),
      );
      const v1 = await testPrisma.version.create({
        data: {
          prototypeId: id,
          number: 1,
          storagePath: `${id}/v1/`,
          sizeBytes: 1n,
          fileCount: 3,
          uploadedBy: 'jnovak',
        },
      });
      await testPrisma.prototype.update({
        where: { id },
        data: { currentVersionId: v1.id, lastVersionNumber: 1 },
      });

      for (const [path, type] of [
        ['/app.js', /^(text|application)\/javascript/],
        ['/data.json', /^application\/json/],
        ['/', /^text\/html/],
      ] as const) {
        const res = await get(path, `demo-zapis.${domain}`);
        const file = path === '/' ? 'index.html' : path.slice(1);
        expect(res.status).toBe(200);
        expect(res.body).toEqual(bytesOf(written[file]));
        expect(res.headers['content-type']).toMatch(type);
      }
    });
  });

  describe('B04-AK3: co se jako prototyp neobsluhuje', () => {
    it('smazaný prototyp vrátí 404, i když jeho soubory v úložišti zůstaly', async () => {
      await seedPrototype({
        subdomain: 'demo-smazany',
        versions: [{ 'index.html': 'smazaný' }],
        state: 'SMAZANY',
      });

      for (const path of ['/', '/index.html'])
        expect((await get(path, `demo-smazany.${domain}`)).status).toBe(404);
    });

    it('po smazání a novém založení téže subdomény vrací nový prototyp', async () => {
      await seedPrototype({
        subdomain: 'demo-znovu',
        versions: [{ 'index.html': 'starý' }],
        state: 'SMAZANY',
      });
      await seedPrototype({ subdomain: 'demo-znovu', versions: [{ 'index.html': 'nový' }] });

      const res = await get('/', `demo-znovu.${domain}`);

      expect(res.status).toBe(200);
      expect(res.text).toBe('nový');
    });

    it('neznámá subdoména vrátí 404', async () => {
      expect((await get('/', `neznamy.${domain}`)).status).toBe(404);
    });

    it('prototyp bez aktuální verze vrátí 404', async () => {
      await seedPrototype({
        subdomain: 'demo-bez-verze',
        versions: [{ 'index.html': 'v1' }],
        current: null,
      });

      for (const path of ['/', '/index.html'])
        expect((await get(path, `demo-bez-verze.${domain}`)).status).toBe(404);
    });

    it('portálový host se jako prototyp neobsluhuje', async () => {
      await seedPrototype({
        subdomain: 'portal',
        versions: [{ 'index.html': 'prototyp portal', 'styles.css': 'prototyp portal css' }],
      });

      for (const path of ['/styles.css', '/index.html']) {
        const res = await get(path, `portal.${domain}`);
        expect(res.status).not.toBe(200);
        expect(res.text).not.toContain('prototyp portal');
      }
    });

    it.each([
      domain,
      'demo-klient.example.com',
      `demo-klient.${domain}.example.com`,
      `x${domain}`,
      '',
    ])('host mimo <sub>.<doména> vrátí 404 (Host "%s")', async (other) => {
      const res = await get('/styles.css', other);

      expect(res.status).toBe(404);
      expect(res.text).not.toContain(files['styles.css']);
    });

    it.each([
      `demo-klient.${domain}:3000`,
      `Demo-Klient.PROTO.localhost`,
      `DEMO-KLIENT.${domain}:443`,
    ])('Host s portem a velkými písmeny se obslouží (%s)', async (mixed) => {
      const res = await get('/styles.css', mixed);

      expect(res.status).toBe(200);
      expect(res.text).toBe(files['styles.css']);
    });
  });

  describe('NFR-03: nic mimo <id>/v<n>/ aktuální verze', () => {
    let other: { id: string };

    beforeEach(async () => {
      other = await seedPrototype({
        subdomain: 'demo-jiny',
        versions: [{ 'index.html': 'jiný', 'secret.txt': 'TAJNE-JINY' }],
      });
      await putTyped(`${demo.id}/secret.txt`, 'TAJNE-MIMO-VERZI');
      await putObject('secret.txt', 'TAJNE-KOREN');
    });

    const paths = () => [
      '/../secret.txt',
      '/docs/../styles.css',
      '/%2e%2e/secret.txt',
      '/%2E%2E/secret.txt',
      '/.%2e/secret.txt',
      '/..%2fsecret.txt',
      '/docs/..%2f..%2fsecret.txt',
      '/%2e%2e%2f%2e%2e%2fsecret.txt',
      `/%2e%2e/%2e%2e/${other.id}/v1/secret.txt`,
      `/..%2f..%2f${other.id}%2fv1%2fsecret.txt`,
      '/..\\secret.txt',
      '/..%5csecret.txt',
      '/docs%5c..%5c..%5csecret.txt',
      '/docs\\..\\..\\secret.txt',
    ];

    it('traversal vrátí 404 a nic mimo verzi nevydá', async () => {
      for (const path of paths()) {
        const res = await get(path);
        expect({ path, status: res.status }).toEqual({ path, status: 404 });
        expect(res.text).not.toMatch(/TAJNE|color/);
      }
    });

    it('neplatné kódování cesty vrátí 404, ne 500', async () => {
      for (const path of ['/%E0%A4%A', '/%', '/styles%zz.css'])
        expect({ path, status: (await get(path)).status }).toEqual({ path, status: 404 });
    });
  });

  describe('metody a hlavičky', () => {
    it('GET nese Content-Type, Content-Length, Cache-Control: no-cache a nosniff', async () => {
      const res = await get('/styles.css');

      expect(res.status).toBe(200);
      expect(res.headers['content-length']).toBe(String(bytesOf(files['styles.css']).length));
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('HEAD vrátí hlavičky jako GET bez těla', async () => {
      const res = await get('/data.json', host, 'HEAD');

      expect(res.status).toBe(200);
      expect(res.body.length).toBe(0);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.headers['content-length']).toBe(String(bytesOf(files['data.json']).length));
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('HEAD na neexistující soubor vrátí 404', async () => {
      expect((await get('/neexistuje.css', host, 'HEAD')).status).toBe(404);
    });

    it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])(
      '%s vrátí 405 s Allow: GET, HEAD',
      async (method) => {
        for (const path of ['/styles.css', '/neexistuje.css']) {
          const res = await get(path, host, method);
          expect({ path, status: res.status }).toEqual({ path, status: 405 });
          expect(
            res.headers.allow
              ?.split(',')
              .map((m) => m.trim())
              .sort(),
          ).toEqual(['GET', 'HEAD']);
        }
      },
    );
  });

  describe('review B04: návštěvník, který odejde dřív, než úložiště odpoví', () => {
    afterEach(() => jest.restoreAllMocks());

    it('víc přerušených požadavků než soketů k S3: další GET vrátí 200, v logu žádná chyba', async () => {
      const logs = captureLogs();
      const n = READ_MAX_SOCKETS + 20;
      const storage = t.app.get(StorageService, { strict: false });
      const server: Server = t.app.getHttpServer();
      const [allRead, readStarted] = countdown(n);
      const [allGone, socketClosed] = countdown(n);
      const [allServed, readDone] = countdown(n);
      const onConnection = (socket: Socket) => socket.on('close', socketClosed);
      server.on('connection', onConnection);
      // The real read holds an S3 socket, the visitor leaves before handle() gets the body.
      const read = storage.read.bind(storage);
      const spy = jest.spyOn(storage, 'read').mockImplementation(async (...args) => {
        readStarted();
        const file = await read(...args);
        await allGone;
        readDone();
        return file;
      });

      try {
        await Promise.all(range(n).map(() => sendAndLeave(t.url, host, '/styles.css', allRead)));
        await within(10000, allServed);
      } finally {
        server.off('connection', onConnection);
        spy.mockRestore();
      }

      const res = await within(5000, get('/styles.css'));
      expect(res.status).toBe(200);
      expect(res.text).toBe(files['styles.css']);
      expect(logs.entries.filter((e) => e.level === 'error')).toEqual([]);
    });
  });

  describe('review B04 kolo 2: návštěvník, který nečte, odejde uprostřed těla nebo posílá HEAD', () => {
    // Far more than loopback socket buffers take in while the visitor does not read.
    const big = Buffer.alloc(32 * 1024 ** 2, 7);
    let config: AppConfig;
    let idleTimeout: number;
    let server: Server;
    let storage: StorageService;
    let reads: Promise<StoredFile | null>[];

    beforeEach(async () => {
      await putTyped(`${demo.id}/v1/velky.bin`, big);
      config = t.app.get<AppConfig>(APP_CONFIG);
      idleTimeout = config.servingIdleTimeoutMs;
      server = t.app.getHttpServer();
      storage = t.app.get(StorageService, { strict: false });
      reads = [];
      const read = storage.read.bind(storage);
      jest.spyOn(storage, 'read').mockImplementation((...args) => {
        const file = read(...args);
        reads.push(file);
        return file;
      });
    });

    afterEach(() => {
      config.servingIdleTimeoutMs = idleTimeout;
      jest.restoreAllMocks();
    });

    /** The S3 body of the `i`-th read. */
    const bodyOf = async (i: number) => (await reads[i])!.body;

    it('SERVING_IDLE_TIMEOUT_MS: výchozí 60 s, hodnota z prostředí', () => {
      expect(loadConfig(testEnv).servingIdleTimeoutMs).toBe(60000);
      expect(loadConfig({ ...testEnv, SERVING_IDLE_TIMEOUT_MS: '1500' }).servingIdleTimeoutMs).toBe(
        1500,
      );
      expect(() => loadConfig({ ...testEnv, SERVING_IDLE_TIMEOUT_MS: 'chvíli' })).toThrow(
        /SERVING_IDLE_TIMEOUT_MS/,
      );
    });

    it('návštěvník, který nečte: po SERVING_IDLE_TIMEOUT_MS nečinnosti se spojení zavře a čtení z S3 uvolní', async () => {
      config.servingIdleTimeoutMs = 300;
      const accepted = new Promise<Socket>((resolve) => server.once('connection', resolve));
      const visitor = sendAndStall(t.url, host, '/velky.bin');

      try {
        const socket = await accepted;
        await within(5000, new Promise((resolve) => socket.once('close', resolve)));
        await until(2000, () => reads.length === 1);
        const body = await bodyOf(0);
        await until(2000, () => body.destroyed);
      } finally {
        visitor.destroy();
      }
    });

    it('pomalé čtení s pauzami kratšími než SERVING_IDLE_TIMEOUT_MS dostane celé tělo', async () => {
      config.servingIdleTimeoutMs = 300;
      const started = Date.now();

      const received = await within(
        20000,
        readSlowly(t.url, host, '/velky.bin', 4 * 1024 ** 2, 150),
      );

      expect(received).toBeGreaterThan(big.length);
      expect(Date.now() - started).toBeGreaterThan(2 * config.servingIdleTimeoutMs);
    });

    it('návštěvník odejde uprostřed těla: čtení z S3 se zavře', async () => {
      await within(5000, readFirstChunkAndLeave(t.url, host, '/velky.bin'));

      const body = await bodyOf(0);
      await until(2000, () => body.destroyed);
    });

    it('HEAD neobsadí čtecí fond: po READ_MAX_SOCKETS + 20 HEAD na velký soubor GET vrátí 200', async () => {
      jest.restoreAllMocks();

      for (let i = 0; i < READ_MAX_SOCKETS + 20; i++) {
        const res = await within(5000, get('/velky.bin', host, 'HEAD'));
        expect(res.status).toBe(200);
      }

      const res = await within(5000, get('/styles.css'));
      expect(res.status).toBe(200);
      expect(res.text).toBe(files['styles.css']);
    });
  });

  describe('B04-AK5: registrovaná nedostupnost (FaultService)', () => {
    let faults: FaultService;

    beforeEach(async () => {
      faults = t.app.get(FaultService, { strict: false });
      await seedPrototype({ subdomain: 'demo-jiny', versions: [{ 'index.html': 'jiný' }] });
    });

    it('vrací 500 jen pro danou subdoménu a jen do odregistrování', async () => {
      const unregister = faults.register({ kind: 'serving', subdomain: 'demo-klient' });
      try {
        expect((await get('/')).status).toBe(500);
        expect((await get('/styles.css')).status).toBe(500);
        expect((await get('/', `DEMO-KLIENT.${domain}:3000`)).status).toBe(500);
        expect((await get('/', `demo-jiny.${domain}`)).status).toBe(200);
      } finally {
        unregister();
      }

      const res = await get('/');
      expect(res.status).toBe(200);
      expect(res.text).toBe(files['index.html']);
    });

    it('souběžné registrace téže subdomény: 500 trvá, dokud neodregistruje poslední', async () => {
      const first = faults.register({ kind: 'serving', subdomain: 'demo-klient' });
      const second = faults.register({ kind: 'serving', subdomain: 'demo-klient' });

      first();
      first();
      expect((await get('/')).status).toBe(500);

      second();
      expect((await get('/')).status).toBe(200);
    });

    it('during: nedostupnost platí jen po dobu funkce, i když funkce vyhodí', async () => {
      const fault = { kind: 'serving', subdomain: 'demo-klient' } as const;

      const inside = await faults.during(fault, async () => (await get('/')).status);
      expect(inside).toBe(500);
      expect((await get('/')).status).toBe(200);

      const boom = new Error('boom');
      await expect(
        faults.during(fault, async () => {
          expect((await get('/')).status).toBe(500);
          throw boom;
        }),
      ).rejects.toBe(boom);
      expect((await get('/')).status).toBe(200);
    });

    it('registrace pro prototyp nemění obsluhu (jen serving podle subdomény)', async () => {
      const unregister = faults.register({ kind: 'write', prototypeId: demo.id });
      try {
        expect((await get('/')).status).toBe(200);
      } finally {
        unregister();
      }
    });
  });
});
