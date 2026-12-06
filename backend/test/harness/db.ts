import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';

export const testPrisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

/** TRUNCATE is not blocked by the append-only trigger on history, so it may clean up. */
export async function resetDb(): Promise<void> {
  await testPrisma.$executeRawUnsafe('TRUNCATE "HistoryEntry", "Version", "Prototype"');
}
