import type { HistoryResponse } from '../src/api/api.types';
import { PrismaClient } from '../src/generated/prisma/client';
import { createTestApp, type TestApp } from './harness';
import { seedRecords } from './harness/records';

describe('B07 doplněno z review B05 a F05: historie', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  afterEach(() => jest.restoreAllMocks());

  beforeEach(async () => {
    await seedRecords({
      subdomain: 'demo-klient',
      history: [
        { time: '2026-11-01T08:00:00.000Z', action: 'NOVY_PROTOTYP', versionNumber: 1 },
        { time: '2026-11-02T08:00:00.000Z', action: 'NOVA_VERZE', versionNumber: 2 },
        { time: '2026-11-03T08:00:00.000Z', action: 'NOVA_VERZE', versionNumber: 3 },
      ],
    });
    await seedRecords({
      subdomain: 'demo-b',
      state: 'SMAZANY',
      history: [{ time: '2026-11-04T08:00:00.000Z', action: 'SMAZANI', versionNumber: null }],
    });
  });

  describe('GET /api/history/subdomains přes groupBy', () => {
    it('subdomény seskupí databáze, celá tabulka historie se nenačítá', async () => {
      const prisma = t.app.get(PrismaClient, { strict: false });
      const findMany = jest.spyOn(prisma.historyEntry, 'findMany');
      const groupBy = jest.spyOn(prisma.historyEntry, 'groupBy');

      const res = await (await t.loginAs('jnovak')).get('/api/history/subdomains');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(['demo-b', 'demo-klient']);
      expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ by: ['subdomain'] }));
      expect(findMany).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/history: roky 0 až 99 (setUTCFullYear místo Date.UTC)', () => {
    const query = async (params: Record<string, string>) =>
      (await t.loginAs('jnovak')).get('/api/history').query(params);

    it('from=0020-01-01 je platné datum a vrátí všechny záznamy', async () => {
      const res = await query({ from: '0020-01-01T00:00:00.000Z' });

      expect(res.status).toBe(200);
      expect((res.body as HistoryResponse).summary).toEqual({ total: 4, failed: 0 });
    });

    it('to=0099-12-31 je platné datum a vrátí prázdný výsledek', async () => {
      const res = await query({ to: '0099-12-31T23:59:59+01:00' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ entries: [], summary: { total: 0, failed: 0 } });
    });

    it('neexistující den v roce pod 100 dál vrátí 400 (0021-02-29)', async () => {
      const res = await query({ from: '0021-02-29T00:00:00Z' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        message: 'Parametr from musí být datum a čas ve formátu ISO 8601 s časovou zónou.',
      });
    });
  });
});
