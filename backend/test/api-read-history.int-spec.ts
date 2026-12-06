import type { HistoryEntryItem, HistoryResponse } from '../src/api/api.types';
import { createTestApp, testPrisma, type TestApp } from './harness';
import { seedRecords, type SeedEntry, type SeedRecordsOptions } from './harness/records';

const unavailable = 'Prototyp na subdoméně neodpověděl (HTTP 500).';

// Listopad, jak ho posílá FE: hranice v místním čase (Praha, UTC+1).
const november = { from: '2026-11-01T00:00:00+01:00', to: '2026-12-01T00:00:00+01:00' };
// Tentýž měsíc v UTC, posune hranice o hodinu (záznamy b a f se vymění).
const novemberUtc = { from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };

type Key = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';

// AK-18: v listopadu 3 změny demo-klient (c neúspěšná) a 1 úspěšná demo-b. Záznam b je přesně na
// začátku listopadu v Praze (patří do něj), f přesně na konci (nepatří). Pořadí vložení
// schválně neodpovídá času.
const klient: Partial<Record<Key, SeedEntry>> = {
  c: {
    time: '2026-11-03T10:15:00.000Z',
    user: 'pdvorak',
    action: 'NOVA_VERZE',
    versionNumber: 3,
    error: unavailable,
  },
  a: { time: '2026-10-20T08:00:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 },
  d: {
    time: '2026-11-20T15:00:00.000Z',
    user: 'pdvorak',
    action: 'NAVRAT_VERZE',
    versionNumber: 1,
  },
  b: { time: '2026-10-31T23:00:00.000Z', action: 'NOVA_VERZE', versionNumber: 2 },
};
const demoB: Partial<Record<Key, SeedEntry>> = {
  f: { time: '2026-11-30T23:00:00.000Z', user: 'pdvorak', action: 'NOVA_VERZE', versionNumber: 2 },
  e: {
    time: '2026-11-12T09:30:00.000Z',
    user: 'pdvorak',
    action: 'NOVY_PROTOTYP',
    versionNumber: 1,
  },
};
const stary: Partial<Record<Key, SeedEntry>> = {
  h: { time: '2026-10-28T12:00:00.000Z', action: 'SMAZANI', versionNumber: null },
  g: { time: '2026-10-05T11:20:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 },
};

/** Seeds the prototype and returns its entries in the API shape, by key. */
async function seed(
  options: Omit<SeedRecordsOptions, 'history'>,
  entries: Partial<Record<Key, SeedEntry>>,
): Promise<Partial<Record<Key, HistoryEntryItem>>> {
  const keyed = Object.entries(entries) as [Key, SeedEntry][];
  const { id, historyIds } = await seedRecords({ ...options, history: keyed.map(([, e]) => e) });
  return Object.fromEntries(
    keyed.map(([key, e], i) => [
      key,
      {
        id: historyIds[i],
        time: e.time,
        user: e.user ?? 'jnovak',
        prototypeId: id,
        subdomain: options.subdomain,
        action: e.action,
        versionNumber: e.versionNumber,
        outcome: e.error ? 'NEUSPECH' : 'USPECH',
        error: e.error ?? null,
      },
    ]),
  );
}

describe('B05: historie nasazení (FR-17, NFR-05)', () => {
  let t: TestApp;
  let entry: Record<Key, HistoryEntryItem>;
  const pick = (...keys: Key[]) => keys.map((k) => entry[k]);

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    entry = {
      ...(await seed({ subdomain: 'demo-stary', state: 'SMAZANY' }, stary)),
      ...(await seed({ subdomain: 'demo-klient' }, klient)),
      ...(await seed({ subdomain: 'demo-b', createdBy: 'pdvorak' }, demoB)),
    } as Record<Key, HistoryEntryItem>;
  });

  const history = async (query: Record<string, string | string[]> = {}) =>
    (await t.loginAs('jnovak')).get('/api/history').query(query);

  const expectHistory = async (
    query: Record<string, string>,
    entries: HistoryEntryItem[],
    summary: HistoryResponse['summary'],
  ) => {
    const res = await history(query);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body).toEqual({ entries, summary } satisfies HistoryResponse);
  };

  describe('bez session', () => {
    it.each(['/api/history', '/api/history/subdomains'])('GET %s vrátí 401', async (path) => {
      const res = await t.portal().get(path).expect(401);

      expect(res.body).toEqual({ message: 'Nepřihlášen' });
    });
  });

  describe('GET /api/history', () => {
    it('AK-18: listopad ukáže 4 záznamy od nejnovějšího a souhrn 4 změny, 1 neúspěšná', async () => {
      await expectHistory(november, pick('d', 'e', 'c', 'b'), { total: 4, failed: 1 });
    });

    it('AK-18: listopad a demo-klient ukáže 3 záznamy a souhrn 3 změny, 1 neúspěšná', async () => {
      await expectHistory({ ...november, subdomain: 'demo-klient' }, pick('d', 'c', 'b'), {
        total: 3,
        failed: 1,
      });
    });

    it('hranice s posunem Z (toISOString) se porovnávají jako okamžik', async () => {
      await expectHistory(novemberUtc, pick('f', 'd', 'e', 'c'), { total: 4, failed: 1 });
      await expectHistory({ ...novemberUtc, subdomain: 'demo-klient' }, pick('d', 'c'), {
        total: 2,
        failed: 1,
      });
    });

    it('interval [from, to): záznam přesně ve from patří do období', async () => {
      await expectHistory(
        { from: '2026-11-30T23:00:00.000Z', to: '2026-11-30T23:00:00.001Z' },
        pick('f'),
        { total: 1, failed: 0 },
      );
    });

    it('interval [from, to): záznam přesně v to do období nepatří', async () => {
      await expectHistory(
        { from: '2026-11-30T22:59:59.999Z', to: '2026-11-30T23:00:00.000Z' },
        [],
        { total: 0, failed: 0 },
      );
    });

    it('jen from: od včetně bez horní hranice', async () => {
      await expectHistory({ from: '2026-11-20T15:00:00Z' }, pick('f', 'd'), {
        total: 2,
        failed: 0,
      });
    });

    it('jen to: do bez dolní hranice, včetně smazaného prototypu', async () => {
      await expectHistory({ to: '2026-10-20T08:00:00.001Z' }, pick('a', 'g'), {
        total: 2,
        failed: 0,
      });
    });

    it('bez filtru vrátí všechny záznamy od nejnovějšího', async () => {
      await expectHistory({}, pick('f', 'd', 'e', 'c', 'b', 'h', 'a', 'g'), {
        total: 8,
        failed: 1,
      });
    });

    it('prázdné parametry znamenají bez filtru', async () => {
      await expectHistory(
        { subdomain: '', from: '', to: '' },
        pick('f', 'd', 'e', 'c', 'b', 'h', 'a', 'g'),
        { total: 8, failed: 1 },
      );
    });

    it('filtr na smazaný prototyp vrátí jeho záznamy se subdoménou demo-stary', async () => {
      await expectHistory({ subdomain: 'demo-stary' }, pick('h', 'g'), { total: 2, failed: 0 });
      expect(entry.h).toMatchObject({ action: 'SMAZANI', versionNumber: null });
    });

    it('filtr na subdoménu vrátí záznamy smazaného i nového prototypu se stejnou subdoménou', async () => {
      const reused = await seed(
        { subdomain: 'demo-stary' },
        { a: { time: '2026-11-10T08:00:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 } },
      );

      await expectHistory({ subdomain: 'demo-stary' }, [reused.a!, ...pick('h', 'g')], {
        total: 3,
        failed: 0,
      });
      expect(reused.a!.prototypeId).not.toBe(entry.h.prototypeId);
    });

    it('neznámá subdoména vrátí prázdný výsledek a souhrn 0/0', async () => {
      await expectHistory({ ...november, subdomain: 'neexistuje' }, [], { total: 0, failed: 0 });
    });

    it('from po to vrátí prázdný výsledek, ne chybu', async () => {
      await expectHistory({ from: november.to, to: november.from }, [], { total: 0, failed: 0 });
    });

    it.each<[string, Record<string, string | string[]>]>([
      ['from není datum', { from: 'abc' }],
      ['to s neexistujícím dnem', { to: '2026-11-31T00:00:00Z' }],
      ['from bez časové zóny', { from: '2026-11-01T00:00:00' }],
      ['from jen datum', { from: '2026-11-01' }],
      ['from v jiném formátu, který Date přijme', { from: '11/01/2026' }],
      ['from jako číslo', { from: '1' }],
      ['from dvakrát', { from: [november.from, novemberUtc.from] }],
      ['subdomain dvakrát', { subdomain: ['demo-klient', 'demo-b'] }],
    ])('neplatné parametry (%s) vrátí 400 s hláškou', async (_, query) => {
      const res = await history(query);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: expect.any(String) as unknown });
      expect((res.body as { message: string }).message).not.toBe('');
    });
  });

  describe('GET /api/history/subdomains', () => {
    it('vrátí subdomény z historie včetně smazaných, bez duplicit, seřazené po znacích', async () => {
      await seed(
        { subdomain: 'demo-klient', state: 'SMAZANY' },
        { a: { time: '2026-09-01T08:00:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 } },
      );
      await seed(
        { subdomain: 'demo1' },
        { a: { time: '2026-11-15T08:00:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 } },
      );
      // Not in the history, so not in the filter either (api.md: "v historii").
      await seedRecords({ subdomain: 'bez-historie' });

      const res = await (await t.loginAs('jnovak')).get('/api/history/subdomains');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      // Code point order as Array.prototype.sort, a locale collation would put demo1 first.
      expect(res.body).toEqual(['demo-b', 'demo-klient', 'demo-stary', 'demo1']);
    });
  });

  describe('AK-15 část, NFR-05: historie nemá zápisový endpoint', () => {
    const methods = ['post', 'put', 'patch', 'delete'] as const;
    const paths = ['/api/history', '/api/history/:id', '/api/history/subdomains'];

    it.each(methods.flatMap((m) => paths.map((p) => [m, p] as const)))(
      '%s %s vrátí 404 nebo 405 a záznamy zůstanou',
      async (method, path) => {
        const before = await testPrisma.historyEntry.findMany({ orderBy: { time: 'asc' } });
        const agent = await t.loginAs('jnovak');

        const res = await agent[method](path.replace(':id', entry.c.id))
          .set('X-Portal-Request', '1')
          .send({ user: 'mspravce', outcome: 'USPECH', error: null });

        expect([404, 405]).toContain(res.status);
        expect(await testPrisma.historyEntry.findMany({ orderBy: { time: 'asc' } })).toEqual(
          before,
        );
      },
    );
  });
});
