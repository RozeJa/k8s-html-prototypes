import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { Test, type TestingModule } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { ConfigModule } from '../src/config/config.module';
import {
  InvalidStorageKeyError,
  StorageDeleteError,
  StorageWriteError,
} from '../src/storage/storage.errors';
import { hasForbiddenKeyChar } from '../src/storage/key-chars';
import { StorageModule } from '../src/storage/storage.module';
import {
  READ_MAX_SOCKETS,
  StorageService,
  versionPrefix,
  type FileToWrite,
  type VersionRef,
} from '../src/storage/storage.service';
import { getObjectText, listKeys, putObject, testBucket, testS3 } from './harness';
import { putMany, rejection, within } from './harness/prototypes';

async function head(key: string) {
  return testS3.send(new HeadObjectCommand({ Bucket: testBucket, Key: key }));
}

async function bytes(key: string): Promise<Buffer> {
  const res = await testS3.send(new GetObjectCommand({ Bucket: testBucket, Key: key }));
  return Buffer.from(await res.Body!.transformToByteArray());
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('B04: StorageService', () => {
  let moduleRef: TestingModule;
  let storage: StorageService;
  let id: string;
  let v1: VersionRef;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, StorageModule],
    }).compile();
    storage = moduleRef.get(StorageService);
  });

  afterAll(() => moduleRef.close());

  beforeEach(() => {
    id = randomUUID();
    v1 = { prototypeId: id, versionNumber: 1 };
  });

  describe('B04-AK2, AK-28: zápis jen pod <id>/v<n>/', () => {
    it('versionPrefix je <id>/v<n>/', () => {
      expect(versionPrefix({ prototypeId: id, versionNumber: 3 })).toBe(`${id}/v3/`);
    });

    it('AK-28: zapíše soubory pod <id>/v<n>/ a vrátí klíče v pořadí zápisu', async () => {
      const keys = await storage.writeFiles({ prototypeId: id, versionNumber: 2 }, [
        { path: 'index.html', body: '<h1>Ahoj</h1>' },
        { path: 'app.js', body: 'console.log(1)' },
        { path: 'docs/data.json', body: '{}' },
      ]);

      expect(keys).toEqual([`${id}/v2/index.html`, `${id}/v2/app.js`, `${id}/v2/docs/data.json`]);
      expect((await listKeys()).sort()).toEqual([...keys].sort());
    });

    it.each([
      ['index.html', /^text\/html/],
      ['styles.css', /^text\/css/],
      ['STYLES.CSS', /^text\/css/],
      ['app.js', /^(text|application)\/javascript/],
      ['data.json', /^application\/json/],
      ['img/logo.png', /^image\/png$/],
      ['img/icon.svg', /^image\/svg\+xml/],
      ['font.woff2', /^font\/woff2$/],
      ['soubor.neznama', /^application\/octet-stream$/],
      ['LICENSE', /^application\/octet-stream$/],
    ])('AK-28: %s dostane Content-Type podle přípony', async (path, type) => {
      const [key] = await storage.writeFiles(v1, [{ path, body: 'x' }]);

      expect((await head(key)).ContentType).toMatch(type);
    });

    it('AK-28: obsah se uloží beze změny', async () => {
      const binary = Uint8Array.from(range(256));
      const text = '﻿{ "jméno": "Kůň" }\r\n';
      const [binKey, textKey] = await storage.writeFiles(v1, [
        { path: 'a.bin', body: binary },
        { path: 'data.json', body: text },
      ]);

      expect(await bytes(binKey)).toEqual(Buffer.from(binary));
      expect(await bytes(textKey)).toEqual(Buffer.from(text, 'utf8'));
    });

    it('zapisuje proudem (soubor větší než část multipart uploadu)', async () => {
      const chunk = Buffer.alloc(1024 * 1024, 7);
      const chunks = range(6).map((i) => Buffer.concat([chunk, Buffer.from([i])]));
      const expected = Buffer.concat(chunks);

      const [key] = await storage.writeFiles(v1, [
        { path: 'big.bin', body: Readable.from(chunks), size: expected.length },
      ]);

      const stored = await bytes(key);
      expect(stored.length).toBe(expected.length);
      expect(createHash('sha256').update(stored).digest('hex')).toBe(
        createHash('sha256').update(expected).digest('hex'),
      );
    });

    it('přijme i asynchronní zdroj souborů', async () => {
      async function* source(): AsyncIterable<FileToWrite> {
        await Promise.resolve();
        yield { path: 'index.html', body: 'a' };
        yield { path: 'b.css', body: 'b' };
      }

      expect(await storage.writeFiles(v1, source())).toEqual([
        `${id}/v1/index.html`,
        `${id}/v1/b.css`,
      ]);
    });
  });

  describe('B04-AK4: zápis mimo <id>/v<n>/ adaptér odmítne', () => {
    it.each([
      '',
      '/index.html',
      '..',
      '../index.html',
      '../../x/v1/index.html',
      'docs/../index.html',
      'docs/../../v2/index.html',
      '.',
      './index.html',
      'docs/./index.html',
      'docs//index.html',
      'docs/',
      'docs\\index.html',
      '..\\..\\index.html',
      // Review B04: control characters and anything outside XML 1.0 Char (MalformedXML).
      'a\u0000b',
      'a\u0001b',
      'a\tb',
      'a\nb',
      'a\rb',
      'a\u007fb',
      'a\ufffeb',
      'a\uffffb',
      'a\ud800b',
      'a\udc00b',
      'a\ude00\ud83db',
    ])('NFR-03: cesta %j', async (path) => {
      const err = await rejection(storage.writeFiles(v1, [{ path, body: 'x' }]));

      expect(err).toBeInstanceOf(StorageWriteError);
      expect((err as StorageWriteError).cause).toBeInstanceOf(InvalidStorageKeyError);
      expect((err as StorageWriteError).writtenKeys).toEqual([]);
      expect(await listKeys()).toEqual([]);
    });

    it.each([
      ['id není UUID', { prototypeId: 'demo', versionNumber: 1 }],
      ['prázdné id', { prototypeId: '', versionNumber: 1 }],
      ['id s ..', { prototypeId: '..', versionNumber: 1 }],
      ['id s lomítkem', { prototypeId: `${randomUUID()}/v1`, versionNumber: 1 }],
      ['verze 0', { prototypeId: randomUUID(), versionNumber: 0 }],
      ['záporná verze', { prototypeId: randomUUID(), versionNumber: -1 }],
      ['necelá verze', { prototypeId: randomUUID(), versionNumber: 1.5 }],
      ['verze NaN', { prototypeId: randomUUID(), versionNumber: NaN }],
    ])('NFR-03: %s', async (_name, version) => {
      const err = await rejection(storage.writeFiles(version, [{ path: 'index.html', body: 'x' }]));

      expect(err).toBeInstanceOf(StorageWriteError);
      expect((err as StorageWriteError).cause).toBeInstanceOf(InvalidStorageKeyError);
      expect(await listKeys()).toEqual([]);
    });

    it('neplatná cesta uprostřed: writtenKeys obsahuje jen už zapsané soubory', async () => {
      const err = await rejection(
        storage.writeFiles(v1, [
          { path: 'index.html', body: 'a' },
          { path: '../utek.html', body: 'b' },
          { path: 'pozdeji.css', body: 'c' },
        ]),
      );

      expect(err).toBeInstanceOf(StorageWriteError);
      expect((err as StorageWriteError).cause).toBeInstanceOf(InvalidStorageKeyError);
      expect((err as StorageWriteError).writtenKeys).toEqual([`${id}/v1/index.html`]);
      expect(await listKeys()).toEqual([`${id}/v1/index.html`]);
    });

    it('selhání zdroje souborů: StorageWriteError s příčinou a zapsanými klíči', async () => {
      const broken = new Error('archiv je poškozený');
      async function* source(): AsyncIterable<FileToWrite> {
        await Promise.resolve();
        yield { path: 'index.html', body: 'a' };
        throw broken;
      }

      const err = await rejection(storage.writeFiles(v1, source()));

      expect(err).toBeInstanceOf(StorageWriteError);
      expect((err as StorageWriteError).cause).toBe(broken);
      expect((err as StorageWriteError).writtenKeys).toEqual([`${id}/v1/index.html`]);
    });

    // Review B04: the failed key is in writtenKeys too, S3 may have stored it before the failure.
    it('selhání proudu souboru: StorageWriteError s původní chybou, rozepsaný soubor je mezi klíči k úklidu', async () => {
      const broken = new Error('useknutá položka');
      const stream = new Readable({
        read() {
          this.push(Buffer.alloc(1024, 1));
          this.destroy(broken);
        },
      });

      const err = await rejection(
        storage.writeFiles(v1, [
          { path: 'index.html', body: 'a' },
          { path: 'velky.bin', body: stream, size: 10 * 1024 },
        ]),
      );

      expect(err).toBeInstanceOf(StorageWriteError);
      expect((err as StorageWriteError).cause).toBe(broken);
      expect((err as StorageWriteError).writtenKeys).toEqual([
        `${id}/v1/index.html`,
        `${id}/v1/velky.bin`,
      ]);
      expect(await listKeys()).toEqual([`${id}/v1/index.html`]);
    });

    it('review B04: neplatná cesta zavře proud souboru', async () => {
      const stream = Readable.from([Buffer.from('x')]);

      const err = await rejection(storage.writeFiles(v1, [{ path: '../x.bin', body: stream }]));

      expect((err as StorageWriteError).cause).toBeInstanceOf(InvalidStorageKeyError);
      expect(stream.destroyed).toBe(true);
    });

    it.each([
      ['s chybou', new Error('archiv zavřen')],
      ['bez chyby', undefined],
    ])(
      'review B04: už zavřený proud (%s) odmítne hned, nečeká na timeout',
      async (_name, cause) => {
        const stream = new Readable({ read() {} });
        stream.on('error', () => undefined);
        stream.destroy(cause);

        const err = await within(
          2000,
          rejection(storage.writeFiles(v1, [{ path: 'a.bin', body: stream, size: 10 }])),
        );

        expect(err).toBeInstanceOf(StorageWriteError);
        if (cause) expect((err as StorageWriteError).cause).toBe(cause);
        expect(await listKeys()).toEqual([]);
      },
    );

    it('review B04: pozdní chyba proudu po úspěšném zápisu proces neshodí', async () => {
      // More bytes than declared: S3 answers after `size` bytes while the source is still open.
      let pushed = 0;
      const stream = new Readable({
        read() {
          if (pushed++ < 3) this.push(Buffer.from('hello world'));
        },
      });

      const [key] = await storage.writeFiles(v1, [{ path: 'a.txt', body: stream, size: 5 }]);

      expect(key).toBe(`${id}/v1/a.txt`);
      expect(stream.destroyed).toBe(true);
      expect(() => stream.emit('error', new Error('pozdě'))).not.toThrow();
    });
  });

  describe('review B04: znaky, které klíč nesmí obsahovat (XML 1.0)', () => {
    it.each([
      ['\u0000', true],
      ['\u0001', true],
      ['\t', true],
      ['\n', true],
      ['\u001f', true],
      ['\u007f', true],
      ['\ud800', true],
      ['\udfff', true],
      ['\ufffe', true],
      ['\uffff', true],
      [' ', false],
      ['\u0080', false],
      ['č', false],
      ['\ud7ff', false],
      ['\ue000', false],
      ['\ufffd', false],
      ['😀', false],
      ['\u{10fffd}', false],
    ])('%j: %s', (char, forbidden) => {
      expect(hasForbiddenKeyChar(`docs/a${char}b.html`)).toBe(forbidden);
    });

    it('cesta se znakem mimo BMP (emoji) se zapíše', async () => {
      expect(await storage.writeFiles(v1, [{ path: 'img/😀.png', body: 'x' }])).toEqual([
        `${id}/v1/img/😀.png`,
      ]);
    });
  });

  describe('čtení', () => {
    it('review B04: rozečtené soubory návštěvníků neblokují zápis ani mazání', async () => {
      await storage.writeFiles(v1, [{ path: 'index.html', body: 'x' }]);
      const open = await Promise.all(
        range(READ_MAX_SOCKETS).map(() => storage.read(v1, 'index.html')),
      );
      try {
        await within(5000, storage.writeFiles(v1, [{ path: 'b.css', body: 'b' }]));
        await within(5000, storage.deleteKeys(id, [`${id}/v1/b.css`]));
      } finally {
        for (const file of open) file?.body.destroy();
      }
    });

    it('read vrátí obsah proudem s typem a délkou', async () => {
      await storage.writeFiles(v1, [{ path: 'docs/index.html', body: '<h1>Doc</h1>' }]);

      const file = await storage.read(v1, 'docs/index.html');

      expect(file).not.toBeNull();
      expect(file!.contentType).toMatch(/^text\/html/);
      expect(file!.contentLength).toBe(12);
      const chunks: Buffer[] = [];
      for await (const c of file!.body) chunks.push(c as Buffer);
      expect(Buffer.concat(chunks).toString()).toBe('<h1>Doc</h1>');
    });

    it('read chybějícího souboru vrátí null', async () => {
      expect(await storage.read(v1, 'neexistuje.css')).toBeNull();
    });

    it('read mimo verzi odmítne InvalidStorageKeyError', async () => {
      await putObject(`${id}/secret.txt`, 'tajne');

      await expect(storage.read(v1, '../secret.txt')).rejects.toBeInstanceOf(
        InvalidStorageKeyError,
      );
    });
  });

  describe('smazání prefixu <id>/ (SVC-04)', () => {
    it('smaže všechny verze prototypu včetně více než 1000 objektů (stránkování)', async () => {
      const other = randomUUID();
      const mine = [
        ...range(1001).map((i) => `${id}/v1/f${i}.txt`),
        `${id}/v2/index.html`,
        `${id}/v2/docs/index.html`,
      ];
      const kept = [`${other}/v1/index.html`, 'koren.txt'];
      await putMany([...mine, ...kept]);

      await storage.deletePrefix(id);

      expect(await listKeys(`${id}/`)).toEqual([]);
      expect((await listKeys()).sort()).toEqual([...kept].sort());
    });

    it('review B04: klíče se znaky mimo XML (vzniklé jinou cestou) smaže také, s ostatními', async () => {
      const odd = ['a\u0001b.txt', 'a\tb.txt', 'a\ufffeb.txt', 'a\uffffb.txt'].map(
        (name) => `${id}/v1/${name}`,
      );
      await putMany([...odd, `${id}/v1/index.html`, `${id}/v2/index.html`]);

      try {
        await storage.deletePrefix(id);
        expect(await listKeys(`${id}/`)).toEqual([]);
      } finally {
        // The harness empties the bucket with a batch delete, which these keys would break.
        for (const Key of odd)
          await testS3.send(new DeleteObjectCommand({ Bucket: testBucket, Key }));
      }
    });

    it('prázdný prefix smaže bez chyby (opakované smazání)', async () => {
      await expect(storage.deletePrefix(id)).resolves.toBeUndefined();
    });

    it.each(['', 'demo', '..', '/', `${randomUUID()}/v1`, '*'])(
      'NFR-03: neplatné id "%s" odmítne a nic nesmaže',
      async (bad) => {
        await putMany([`${id}/v1/index.html`, 'koren.txt']);

        const err = await rejection(storage.deletePrefix(bad));

        expect(err).toBeInstanceOf(StorageDeleteError);
        expect((err as StorageDeleteError).cause).toBeInstanceOf(InvalidStorageKeyError);
        expect((await listKeys()).sort()).toEqual([`${id}/v1/index.html`, 'koren.txt'].sort());
      },
    );
  });

  describe('smazání zapsaných klíčů (SVC-06)', () => {
    it('smaže jen zadané klíče, i více než 1000', async () => {
      const keys = await storage.writeFiles(
        { prototypeId: id, versionNumber: 2 },
        range(1001).map((i) => ({ path: `f${i}.txt`, body: String(i) })),
      );
      const kept = [`${id}/v1/index.html`, `${id}/v2/jiny.txt`];
      await putMany(kept);

      await storage.deleteKeys(id, keys);

      expect((await listKeys()).sort()).toEqual([...kept].sort());
    }, 60000);

    it('neexistující klíč nevadí', async () => {
      await expect(storage.deleteKeys(id, [`${id}/v1/neni.txt`])).resolves.toBeUndefined();
    });

    it.each([
      ['klíč jiného prototypu', () => `${randomUUID()}/v1/index.html`],
      ['klíč mimo verzi', (i: string) => `${i}/secret.txt`],
      ['jen prefix verze', (i: string) => `${i}/v1/`],
      ['traversal', (i: string) => `${i}/v1/../v2/index.html`],
      ['neplatná verze', (i: string) => `${i}/vx/index.html`],
      ['celý prefix', (i: string) => `${i}/`],
    ])('NFR-03: %s odmítne a nesmaže nic ani z platných klíčů', async (_name, badKey) => {
      const valid = `${id}/v1/index.html`;
      const bad = badKey(id);
      await putMany([valid, `${id}/v2/index.html`, `${id}/secret.txt`]);
      const before = (await listKeys()).sort();

      const err = await rejection(storage.deleteKeys(id, [valid, bad]));

      expect(err).toBeInstanceOf(StorageDeleteError);
      expect((err as StorageDeleteError).cause).toBeInstanceOf(InvalidStorageKeyError);
      expect((await listKeys()).sort()).toEqual(before);
      expect(await getObjectText(valid)).toBe(valid);
    });
  });
});
