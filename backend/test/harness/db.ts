import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { testEnv } from './env';

export function createPrisma(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export const testPrisma = createPrisma(testEnv.DATABASE_URL);

/** TRUNCATE is not blocked by the append-only trigger on history, so it may clean up. */
export async function resetDb(): Promise<void> {
  await testPrisma.$executeRawUnsafe('TRUNCATE "HistoryEntry", "Version", "Prototype"');
}
