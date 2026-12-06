import { resetDb, testPrisma } from './db';
import { emptyTestBucket, testS3 } from './s3';

let envSnapshot: NodeJS.ProcessEnv;

beforeEach(async () => {
  envSnapshot = { ...process.env };
  await Promise.all([resetDb(), emptyTestBucket()]);
});

// A test may change the environment (e.g. MAX_ARCHIVE_BYTES), it must not leak into the next one.
afterEach(() => {
  for (const name of Object.keys(process.env)) if (!(name in envSnapshot)) delete process.env[name];
  Object.assign(process.env, envSnapshot);
});

afterAll(async () => {
  await testPrisma.$disconnect();
  testS3.destroy();
});
