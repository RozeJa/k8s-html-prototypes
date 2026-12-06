import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { loadConfig } from '../src/config/config';
import { StorageDeleteError, StorageWriteError } from '../src/storage/storage.errors';
import type { StorageService } from '../src/storage/storage.service';
import { testEnv } from './harness';
import { rejection, within } from './harness/prototypes';
import { startS3Stub, storageWith, type S3Stub } from './harness/s3-stub';

// Review B04: S3 that misbehaves in ways Garage cannot be made to, so a stub server answers.
describe('B04: úložiště, které neodpovídá nebo hlásí chybu', () => {
  let stub: S3Stub;
  let storage: StorageService;
  let id: string;

  beforeEach(() => {
    id = randomUUID();
  });

  afterEach(async () => {
    storage?.onApplicationShutdown();
    await stub?.close();
  });

  describe('S3 neodpoví: požadavek skončí chybou po S3_REQUEST_TIMEOUT_MS, nevisí', () => {
    beforeEach(async () => {
      stub = await startS3Stub();
      storage = storageWith({ endpoint: stub.endpoint, requestTimeoutMs: 300 });
    });

    it('zápis textu: StorageWriteError a klíč je mezi klíči k úklidu', async () => {
      const err = await within(
        5000,
        rejection(
          storage.writeFiles({ prototypeId: id, versionNumber: 1 }, [
            { path: 'a.html', body: 'x' },
          ]),
        ),
      );

      expect(err).toBeInstanceOf(StorageWriteError);
      expect((err as StorageWriteError).writtenKeys).toEqual([`${id}/v1/a.html`]);
    });

    it('zápis proudem: StorageWriteError a proud se zavře', async () => {
      const stream = Readable.from([Buffer.alloc(1024, 1)]);

      const err = await within(
        5000,
        rejection(
          storage.writeFiles({ prototypeId: id, versionNumber: 1 }, [
            { path: 'a.bin', body: stream, size: 1024 },
          ]),
        ),
      );

      expect(err).toBeInstanceOf(StorageWriteError);
      expect(stream.destroyed).toBe(true);
    });

    it('čtení skončí chybou', async () => {
      const err = await within(
        5000,
        rejection(storage.read({ prototypeId: id, versionNumber: 1 }, 'index.html')),
      );

      expect(err).toBeInstanceOf(Error);
    });

    it('smazání prefixu: StorageDeleteError', async () => {
      const err = await within(5000, rejection(storage.deletePrefix(id)));

      expect(err).toBeInstanceOf(StorageDeleteError);
    });
  });

  it('čtení se neopakuje: návštěvník čeká na S3, které neodpovídá, jen jeden S3_REQUEST_TIMEOUT_MS', async () => {
    let requests = 0;
    stub = await startS3Stub(() => requests++);
    storage = storageWith({ endpoint: stub.endpoint, requestTimeoutMs: 300 });
    const started = Date.now();

    await within(
      5000,
      rejection(storage.read({ prototypeId: id, versionNumber: 1 }, 'index.html')),
    );

    expect(Date.now() - started).toBeLessThan(2 * 300);
    expect(requests).toBe(1);
  });

  it('DeleteObjects vrátí 200 s Errors: StorageDeleteError s klíčem a kódem', async () => {
    const key = `${id}/v1/index.html`;
    stub = await startS3Stub((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      res.end(
        '<?xml version="1.0" encoding="UTF-8"?>' +
          '<DeleteResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">' +
          `<Error><Key>${key}</Key><Code>AccessDenied</Code><Message>Access Denied</Message></Error>` +
          '</DeleteResult>',
      );
    });
    storage = storageWith({ endpoint: stub.endpoint });

    const err = await rejection(storage.deleteKeys(id, [key]));

    expect(err).toBeInstanceOf(StorageDeleteError);
    expect(String((err as StorageDeleteError).cause)).toMatch(/AccessDenied/);
    expect(String((err as StorageDeleteError).cause)).toContain(key);
  });

  describe('konfigurace timeoutů', () => {
    it('výchozí hodnoty', () => {
      const { s3 } = loadConfig(testEnv);

      expect(s3.connectionTimeoutMs).toBe(5000);
      expect(s3.requestTimeoutMs).toBe(30000);
    });

    it('hodnoty z prostředí', () => {
      const { s3 } = loadConfig({
        ...testEnv,
        S3_CONNECTION_TIMEOUT_MS: '1500',
        S3_REQUEST_TIMEOUT_MS: '60000',
      });

      expect(s3).toMatchObject({ connectionTimeoutMs: 1500, requestTimeoutMs: 60000 });
    });

    it('neplatná hodnota se odmítne', () => {
      expect(() => loadConfig({ ...testEnv, S3_REQUEST_TIMEOUT_MS: 'hodně' })).toThrow(
        /S3_REQUEST_TIMEOUT_MS/,
      );
    });
  });
});
