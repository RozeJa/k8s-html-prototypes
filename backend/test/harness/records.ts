import type { Action } from '../../src/generated/prisma/client';
import { testPrisma } from './db';

export interface SeedVersion {
  number: number;
  uploadedAt: string;
  uploadedBy?: string;
  description?: string | null;
  sizeBytes?: number;
  fileCount?: number;
}

export interface SeedEntry {
  time: string;
  action: Action;
  versionNumber: number | null;
  user?: string;
  /** Set = `NEUSPECH`. */
  error?: string | null;
}

export interface SeedRecordsOptions {
  subdomain: string;
  state?: 'AKTIVNI' | 'SMAZANY';
  createdBy?: string;
  createdAt?: string;
  /** Inserted in the given order, tests mix it up so the API has to sort. */
  versions?: SeedVersion[];
  current?: number | null;
  /** Ids of created entries come back in the same order. */
  history?: SeedEntry[];
}

/** Prototype, versions and history only in the database, the read API never touches S3. */
export async function seedRecords({
  subdomain,
  state = 'AKTIVNI',
  createdBy = 'jnovak',
  createdAt = '2026-10-20T08:00:00.000Z',
  versions = [],
  current = null,
  history = [],
}: SeedRecordsOptions): Promise<{ id: string; historyIds: string[] }> {
  const { id } = await testPrisma.prototype.create({
    data: {
      subdomain,
      state,
      createdBy,
      createdAt: new Date(createdAt),
      lastVersionNumber: Math.max(0, ...versions.map((v) => v.number)),
      deletedAt: state === 'SMAZANY' ? new Date() : null,
    },
  });
  for (const v of versions) {
    const version = await testPrisma.version.create({
      data: {
        prototypeId: id,
        number: v.number,
        storagePath: `${id}/v${v.number}/`,
        description: v.description ?? null,
        sizeBytes: BigInt(v.sizeBytes ?? 1024),
        fileCount: v.fileCount ?? 1,
        uploadedBy: v.uploadedBy ?? 'jnovak',
        uploadedAt: new Date(v.uploadedAt),
      },
    });
    if (v.number === current)
      await testPrisma.prototype.update({ where: { id }, data: { currentVersionId: version.id } });
  }
  const historyIds: string[] = [];
  for (const e of history) {
    const entry = await testPrisma.historyEntry.create({
      data: {
        prototypeId: id,
        subdomain,
        time: new Date(e.time),
        user: e.user ?? 'jnovak',
        action: e.action,
        versionNumber: e.versionNumber,
        outcome: e.error ? 'NEUSPECH' : 'USPECH',
        error: e.error ?? null,
      },
    });
    historyIds.push(entry.id);
  }
  return { id, historyIds };
}
