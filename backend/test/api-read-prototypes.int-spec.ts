import type {
  ConfigResponse,
  HistoryEntryItem,
  PrototypeDetail,
  PrototypeListItem,
} from '../src/api/api.types';
import { createTestApp, type TestApp } from './harness';
import { seedRecords, type SeedEntry, type SeedRecordsOptions } from './harness/records';

const domain = 'proto.localhost';
const urlOf = (subdomain: string, onDomain = domain) => `https://${subdomain}.${onDomain}/`;
const notFound = { message: 'Prototyp neexistuje.' };
const unknownId = '0b9e6c1e-7f2a-4a57-9d55-3f1f5e1c2a10';

// AK-20 a AK-21: verze 1 až 3, aktuální 2 (nahrál jnovak 1. 11.), 4 záznamy historie.
// Verze i historie se vkládají schválně v jiném pořadí, než je má vrátit API.
const demoKlient = {
  subdomain: 'demo-klient',
  createdBy: 'jnovak',
  createdAt: '2026-10-20T08:00:00.000Z',
  current: 2,
  versions: [
    {
      number: 2,
      uploadedBy: 'jnovak',
      uploadedAt: '2026-11-01T13:05:00.000Z',
      description: 'Úprava formuláře',
      sizeBytes: 12_582_912,
      fileCount: 40,
    },
    {
      number: 3,
      uploadedBy: 'pdvorak',
      uploadedAt: '2026-11-03T10:15:00.000Z',
      description: 'Nový ceník',
      sizeBytes: 13_002_342,
      fileCount: 42,
    },
    {
      number: 1,
      uploadedBy: 'jnovak',
      uploadedAt: '2026-10-20T08:00:00.000Z',
      description: null,
      sizeBytes: 524_288,
      fileCount: 3,
    },
  ],
  history: [
    { time: '2026-11-01T13:05:00.000Z', user: 'jnovak', action: 'NOVA_VERZE', versionNumber: 2 },
    { time: '2026-11-04T07:45:00.000Z', user: 'pdvorak', action: 'NAVRAT_VERZE', versionNumber: 2 },
    { time: '2026-10-20T08:00:00.000Z', user: 'jnovak', action: 'NOVY_PROTOTYP', versionNumber: 1 },
    { time: '2026-11-03T10:15:00.000Z', user: 'pdvorak', action: 'NOVA_VERZE', versionNumber: 3 },
  ],
} satisfies SeedRecordsOptions;

/** Expected entries of a seeded prototype, newest first. */
function expectedHistory(
  prototypeId: string,
  subdomain: string,
  history: SeedEntry[],
  ids: string[],
): HistoryEntryItem[] {
  return history
    .map((e, i) => ({
      id: ids[i],
      time: e.time,
      user: e.user ?? 'jnovak',
      prototypeId,
      subdomain,
      action: e.action,
      versionNumber: e.versionNumber,
      outcome: e.error ? ('NEUSPECH' as const) : ('USPECH' as const),
      error: e.error ?? null,
    }))
    .sort((a, b) => b.time.localeCompare(a.time));
}

describe('B05: čtecí API prototypů a konfigurace', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  const getAs = async (path: string, app = t) => (await app.loginAs('jnovak')).get(path);

  describe('bez session', () => {
    it.each(['/api/config', '/api/prototypes', `/api/prototypes/${unknownId}`])(
      'GET %s vrátí 401',
      async (path) => {
        const res = await t.portal().get(path).expect(401);

        expect(res.body).toEqual({ message: 'Nepřihlášen' });
      },
    );
  });

  describe('GET /api/config', () => {
    it('vrátí doménu, adresu portálu, limity a přepínač simulace přesně podle api.md', async () => {
      const res = await getAs('/api/config');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.body).toEqual({
        domain,
        portalHost: 'portal.proto.localhost',
        maxDescriptionLength: 500,
        maxArchiveBytes: 1024 ** 3,
        demoFaults: false,
      } satisfies ConfigResponse);
    });

    it('hodnoty bere z konfigurace (NFR-07)', async () => {
      process.env.PROTOTYPE_DOMAIN = 'prototypy.example.com';
      process.env.MAX_ARCHIVE_BYTES = '1000';
      process.env.DEMO_FAULTS = 'true';
      const custom = await createTestApp();
      try {
        const res = await getAs('/api/config', custom);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({
          domain: 'prototypy.example.com',
          portalHost: 'portal.proto.localhost',
          maxDescriptionLength: 500,
          maxArchiveBytes: 1000,
          demoFaults: true,
        } satisfies ConfigResponse);
      } finally {
        await custom.close();
      }
    });
  });

  describe('GET /api/prototypes (FR-02)', () => {
    it('AK-20: ukáže jen aktivní demo-klient s verzí 2, jnovak a časem 1. 11., demo-stary ne', async () => {
      const { id } = await seedRecords(demoKlient);
      await seedRecords({
        subdomain: 'demo-stary',
        state: 'SMAZANY',
        versions: [{ number: 1, uploadedAt: '2026-10-05T11:20:00.000Z' }],
        current: 1,
      });

      const res = await getAs('/api/prototypes');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      // Version 3 is newer, the list still shows the current version 2.
      expect(res.body).toEqual([
        {
          id,
          subdomain: 'demo-klient',
          url: urlOf('demo-klient'),
          currentVersion: {
            number: 2,
            uploadedBy: 'jnovak',
            uploadedAt: '2026-11-01T13:05:00.000Z',
          },
        },
      ] satisfies PrototypeListItem[]);
    });

    it('vrátí jen AKTIVNI seřazené podle subdomény po znacích', async () => {
      const at = '2026-11-01T10:00:00.000Z';
      const active = (subdomain: string) =>
        seedRecords({ subdomain, versions: [{ number: 1, uploadedAt: at }], current: 1 });
      await active('demo1');
      await seedRecords({ subdomain: 'demo-b', state: 'SMAZANY' });
      await active('zeta');
      const demoB = await active('demo-b');
      await active('alfa');
      await seedRecords({ subdomain: 'demo-a', state: 'SMAZANY' });

      const res = await getAs('/api/prototypes');

      expect(res.status).toBe(200);
      // Code point order as Array.prototype.sort, a locale collation would put demo1 before demo-b.
      expect((res.body as PrototypeListItem[]).map((p) => p.subdomain)).toEqual([
        'alfa',
        'demo-b',
        'demo1',
        'zeta',
      ]);
      expect((res.body as PrototypeListItem[])[1].id).toBe(demoB.id);
    });

    it('aktivní prototyp bez aktuální verze má currentVersion null', async () => {
      const { id } = await seedRecords({
        subdomain: 'demo-novy',
        versions: [{ number: 1, uploadedAt: '2026-11-05T09:00:00.000Z' }],
        current: null,
      });

      const res = await getAs('/api/prototypes');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { id, subdomain: 'demo-novy', url: urlOf('demo-novy'), currentVersion: null },
      ] satisfies PrototypeListItem[]);
    });

    it('bez prototypů vrátí prázdné pole', async () => {
      await seedRecords({ subdomain: 'demo-stary', state: 'SMAZANY' });

      const res = await getAs('/api/prototypes');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('url skládá z domény prototypů v konfiguraci', async () => {
      process.env.PROTOTYPE_DOMAIN = 'prototypy.example.com';
      const custom = await createTestApp();
      try {
        await seedRecords({ subdomain: 'demo-klient' });

        const res = await getAs('/api/prototypes', custom);

        expect(res.status).toBe(200);
        expect((res.body as PrototypeListItem[])[0].url).toBe(
          urlOf('demo-klient', 'prototypy.example.com'),
        );
      } finally {
        await custom.close();
      }
    });
  });

  describe('GET /api/prototypes/:id (FR-10)', () => {
    it('AK-21: 3 verze od nejvyšší s číslem, autorem, časem a popisem, aktuální 2, 4 záznamy historie', async () => {
      const { id, historyIds } = await seedRecords(demoKlient);

      const res = await getAs(`/api/prototypes/${id}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.body).toEqual({
        id,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        createdBy: 'jnovak',
        createdAt: '2026-10-20T08:00:00.000Z',
        currentVersionNumber: 2,
        versions: [
          {
            number: 3,
            uploadedBy: 'pdvorak',
            uploadedAt: '2026-11-03T10:15:00.000Z',
            description: 'Nový ceník',
            sizeBytes: 13_002_342,
            fileCount: 42,
            current: false,
          },
          {
            number: 2,
            uploadedBy: 'jnovak',
            uploadedAt: '2026-11-01T13:05:00.000Z',
            description: 'Úprava formuláře',
            sizeBytes: 12_582_912,
            fileCount: 40,
            current: true,
          },
          {
            number: 1,
            uploadedBy: 'jnovak',
            uploadedAt: '2026-10-20T08:00:00.000Z',
            description: null,
            sizeBytes: 524_288,
            fileCount: 3,
            current: false,
          },
        ],
        history: expectedHistory(id, 'demo-klient', demoKlient.history, historyIds),
      } satisfies PrototypeDetail);
      expect((res.body as PrototypeDetail).history.map((e) => e.time)).toEqual([
        '2026-11-04T07:45:00.000Z',
        '2026-11-03T10:15:00.000Z',
        '2026-11-01T13:05:00.000Z',
        '2026-10-20T08:00:00.000Z',
      ]);
    });

    it('bez aktuální verze: currentVersionNumber null a žádná verze není current', async () => {
      const { id } = await seedRecords({
        subdomain: 'demo-novy',
        createdBy: 'pdvorak',
        createdAt: '2026-11-05T09:00:00.000Z',
        versions: [{ number: 1, uploadedBy: 'pdvorak', uploadedAt: '2026-11-05T09:00:01.000Z' }],
        current: null,
      });

      const res = await getAs(`/api/prototypes/${id}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id,
        subdomain: 'demo-novy',
        url: urlOf('demo-novy'),
        createdBy: 'pdvorak',
        createdAt: '2026-11-05T09:00:00.000Z',
        currentVersionNumber: null,
        versions: [
          {
            number: 1,
            uploadedBy: 'pdvorak',
            uploadedAt: '2026-11-05T09:00:01.000Z',
            description: null,
            sizeBytes: 1024,
            fileCount: 1,
            current: false,
          },
        ],
        history: [],
      } satisfies PrototypeDetail);
    });

    it('historie obsahuje jen záznamy tohoto prototypu, ne dřívějšího se stejnou subdoménou', async () => {
      await seedRecords({
        subdomain: 'demo-klient',
        state: 'SMAZANY',
        history: [
          { time: '2026-09-01T08:00:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 },
          { time: '2026-09-02T08:00:00.000Z', action: 'SMAZANI', versionNumber: null },
        ],
      });
      const { id, historyIds } = await seedRecords(demoKlient);

      const res = await getAs(`/api/prototypes/${id}`);

      expect(res.status).toBe(200);
      expect((res.body as PrototypeDetail).history).toEqual(
        expectedHistory(id, 'demo-klient', demoKlient.history, historyIds),
      );
    });

    it('smazaný prototyp vrátí 404', async () => {
      const { id } = await seedRecords({ ...demoKlient, state: 'SMAZANY' });

      const res = await getAs(`/api/prototypes/${id}`);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(notFound);
    });

    it('neexistující id vrátí 404', async () => {
      await seedRecords(demoKlient);

      const res = await getAs(`/api/prototypes/${unknownId}`);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(notFound);
    });

    it.each(['p-demo-klient', 'abc', unknownId.slice(0, -1), `${unknownId}0`, `${unknownId}%20`])(
      'neplatné UUID %s vrátí 404, ne 400 ani 500',
      async (id) => {
        const res = await getAs(`/api/prototypes/${id}`);

        expect(res.status).toBe(404);
        expect(res.body).toEqual(notFound);
      },
    );
  });
});
