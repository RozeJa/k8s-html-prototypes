import request from 'supertest';
import type { AppConfig } from '../src/config/config';
import { APP_CONFIG } from '../src/config/config.module';
import { createTestApp, emptyTestBucket, listKeys, putObject, testEnv } from './harness';

describe('Harness: createTestApp', () => {
  it('test dostupnosti míří na vlastní HTTP server testovací aplikace (SVC-05)', async () => {
    const t = await createTestApp();
    try {
      const config = t.app.get<AppConfig>(APP_CONFIG);
      expect(config.availabilityCheckBaseUrl).toBe(t.url);
      await request(config.availabilityCheckBaseUrl!)
        .get('/healthz')
        .set('Host', 'demo.proto.localhost')
        .expect(200);
    } finally {
      await t.close();
    }
  });
});

// The two tests depend on their order: the second checks what the first left behind.
describe('Harness: proměnné prostředí se po každém testu obnoví', () => {
  it('test změní a přidá proměnné prostředí', () => {
    process.env.MAX_ARCHIVE_BYTES = '1';
    process.env.S3_BUCKET = 'jiny-bucket';
    delete process.env.SLACK_WEBHOOK_URL;
  });

  it('další test vidí původní prostředí', () => {
    expect(process.env.MAX_ARCHIVE_BYTES).toBeUndefined();
    expect(process.env.S3_BUCKET).toBe(testEnv.S3_BUCKET);
    expect(process.env.SLACK_WEBHOOK_URL).toBe(testEnv.SLACK_WEBHOOK_URL);
  });
});

describe('Harness: úklid bucketu (B07)', () => {
  it('smaže i klíč se zakázaným znakem, který by dávkové mazání v Garage odmítlo', async () => {
    await putObject('00000000-0000-4000-8000-000000000000/v1/a\u0001.html', 'x');
    await putObject('00000000-0000-4000-8000-000000000000/v1/index.html', 'x');

    await emptyTestBucket();

    expect(await listKeys()).toEqual([]);
  });
});
