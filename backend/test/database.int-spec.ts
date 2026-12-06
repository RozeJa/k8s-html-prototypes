import { testPrisma } from './harness';

const prisma = testPrisma;

function createPrototype(subdomain: string, state: 'AKTIVNI' | 'SMAZANY' = 'AKTIVNI') {
  return prisma.prototype.create({
    data: {
      subdomain,
      state,
      createdBy: 'jnovak',
      deletedAt: state === 'SMAZANY' ? new Date() : null,
    },
  });
}

describe('Databáze: zápis podle T5 kap. 5', () => {
  it('B01-AK2: prototyp, verze a záznam historie se zapíší a přečtou', async () => {
    const prototype = await createPrototype('demo');
    expect(prototype.state).toBe('AKTIVNI');
    expect(prototype.lastVersionNumber).toBe(0);
    expect(prototype.currentVersionId).toBeNull();
    expect(prototype.deletedAt).toBeNull();

    // Over 2^31, so sizeBytes must really be a BigInt column.
    const version = await prisma.version.create({
      data: {
        prototypeId: prototype.id,
        number: 1,
        storagePath: `${prototype.id}/v1/`,
        description: 'První verze',
        sizeBytes: 3_000_000_000n,
        fileCount: 3,
        uploadedBy: 'jnovak',
      },
    });
    await prisma.prototype.update({
      where: { id: prototype.id },
      data: { currentVersionId: version.id, lastVersionNumber: 1 },
    });
    await prisma.historyEntry.create({
      data: {
        user: 'jnovak',
        prototypeId: prototype.id,
        subdomain: 'demo',
        action: 'NOVY_PROTOTYP',
        versionNumber: 1,
        outcome: 'USPECH',
      },
    });

    const stored = await prisma.prototype.findUniqueOrThrow({
      where: { id: prototype.id },
      include: { currentVersion: true, history: true },
    });
    expect(stored.currentVersion?.number).toBe(1);
    expect(stored.currentVersion?.sizeBytes).toBe(3_000_000_000n);
    expect(stored.history).toEqual([
      expect.objectContaining({ action: 'NOVY_PROTOTYP', outcome: 'USPECH', error: null }),
    ]);
  });

  it('číslo verze je v rámci prototypu unikátní', async () => {
    const prototype = await createPrototype('demo');
    const version = {
      prototypeId: prototype.id,
      number: 1,
      storagePath: `${prototype.id}/v1/`,
      sizeBytes: 1n,
      fileCount: 1,
      uploadedBy: 'jnovak',
    };
    await prisma.version.create({ data: version });

    await expect(prisma.version.create({ data: version })).rejects.toThrow();
  });

  it('popis změny je omezený na 500 znaků', async () => {
    const prototype = await createPrototype('demo');
    const version = (number: number, description: string) => ({
      prototypeId: prototype.id,
      number,
      storagePath: `${prototype.id}/v${number}/`,
      description,
      sizeBytes: 1n,
      fileCount: 1,
      uploadedBy: 'jnovak',
    });

    await expect(
      prisma.version.create({ data: version(1, 'x'.repeat(500)) }),
    ).resolves.toBeTruthy();
    await expect(prisma.version.create({ data: version(2, 'x'.repeat(501)) })).rejects.toThrow();
  });
});

describe('Historie nasazení se jen přidává (NFR-05)', () => {
  async function createEntry() {
    const prototype = await createPrototype('demo');
    return prisma.historyEntry.create({
      data: {
        user: 'jnovak',
        prototypeId: prototype.id,
        subdomain: 'demo',
        action: 'NOVA_VERZE',
        versionNumber: 2,
        outcome: 'NEUSPECH',
        error: 'Prototyp není dostupný.',
      },
    });
  }

  it('B01-AK4: UPDATE řádku historie skončí chybou databáze', async () => {
    const entry = await createEntry();

    await expect(
      prisma.historyEntry.update({ where: { id: entry.id }, data: { outcome: 'USPECH' } }),
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`UPDATE "HistoryEntry" SET "error" = NULL WHERE "id" = ${entry.id}::uuid`,
    ).rejects.toThrow();
    expect(await prisma.historyEntry.findUniqueOrThrow({ where: { id: entry.id } })).toEqual(entry);
  });

  it('B01-AK4: DELETE řádku historie skončí chybou databáze', async () => {
    const entry = await createEntry();

    await expect(prisma.historyEntry.delete({ where: { id: entry.id } })).rejects.toThrow();
    await expect(prisma.historyEntry.deleteMany({})).rejects.toThrow();
    expect(await prisma.historyEntry.count()).toBe(1);
  });

  it('B01-AK4: smazání prototypu (stav SMAZANY) záznamy historie ponechá', async () => {
    const entry = await createEntry();

    await prisma.prototype.update({
      where: { id: entry.prototypeId },
      data: { state: 'SMAZANY', deletedAt: new Date() },
    });
    expect(await prisma.historyEntry.findUniqueOrThrow({ where: { id: entry.id } })).toEqual(entry);
  });

  it('TRUNCATE trigger nezablokuje, harness ho používá na úklid', async () => {
    await createEntry();

    await prisma.$executeRawUnsafe('TRUNCATE "HistoryEntry", "Version", "Prototype"');
    expect(await prisma.historyEntry.count()).toBe(0);
  });
});

describe('Subdoména je unikátní jen mezi aktivními prototypy (S3)', () => {
  it('B01-AK5: dva aktivní prototypy se stejnou subdoménou DB nepustí', async () => {
    await createPrototype('demo');

    await expect(createPrototype('demo')).rejects.toThrow();
    expect(await prisma.prototype.count({ where: { subdomain: 'demo' } })).toBe(1);
  });

  it('B01-AK5: aktivní a smazaný prototyp se stejnou subdoménou DB pustí', async () => {
    await createPrototype('demo', 'SMAZANY');

    await expect(createPrototype('demo')).resolves.toBeTruthy();
  });

  it('B01-AK5: subdoménu lze po smazání použít opakovaně', async () => {
    const first = await createPrototype('demo');
    await prisma.prototype.update({ where: { id: first.id }, data: { state: 'SMAZANY' } });
    const second = await createPrototype('demo');
    await prisma.prototype.update({ where: { id: second.id }, data: { state: 'SMAZANY' } });

    await expect(createPrototype('demo')).resolves.toBeTruthy();
    expect(await prisma.prototype.count({ where: { subdomain: 'demo' } })).toBe(3);
  });

  it('B01-AK5: smazaný prototyp nejde vrátit do stavu AKTIVNI, když subdoménu už drží jiný', async () => {
    const deleted = await createPrototype('demo', 'SMAZANY');
    await createPrototype('demo');

    await expect(
      prisma.prototype.update({ where: { id: deleted.id }, data: { state: 'AKTIVNI' } }),
    ).rejects.toThrow();
  });
});

describe('Integrita verzí (T5 kap. 5)', () => {
  function createVersion(prototypeId: string, number: number) {
    return prisma.version.create({
      data: {
        prototypeId,
        number,
        storagePath: `${prototypeId}/v${number}/`,
        sizeBytes: 1n,
        fileCount: 1,
        uploadedBy: 'jnovak',
      },
    });
  }

  it('čísla verzí začínají od 1', async () => {
    const prototype = await createPrototype('demo');

    await expect(createVersion(prototype.id, 0)).rejects.toThrow();
    await expect(createVersion(prototype.id, -1)).rejects.toThrow();
    await expect(createVersion(prototype.id, 1)).resolves.toBeTruthy();
  });

  it('aktuální verze nemůže patřit jinému prototypu', async () => {
    const own = await createPrototype('demo');
    const other = await createPrototype('jiny');
    const foreign = await createVersion(other.id, 1);

    await expect(
      prisma.prototype.update({ where: { id: own.id }, data: { currentVersionId: foreign.id } }),
    ).rejects.toThrow();
  });
});
