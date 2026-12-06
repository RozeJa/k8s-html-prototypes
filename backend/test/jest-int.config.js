/** @type {import('jest').Config} */
module.exports = {
  rootDir: '..',
  testMatch: ['<rootDir>/test/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/test/harness/global-setup.ts',
  setupFiles: ['<rootDir>/test/harness/setup-env.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/harness/setup-each.ts'],
  // One shared database and bucket.
  maxWorkers: 1,
  testTimeout: 30000,
};
