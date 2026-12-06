/** @type {import('jest').Config} */
module.exports = {
  rootDir: '..',
  testMatch: ['<rootDir>/test/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/test/harness/global-setup.ts',
  globalTeardown: '<rootDir>/test/harness/global-teardown.ts',
  setupFiles: ['<rootDir>/test/harness/setup-env.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/harness/setup-each.ts'],
  // One database and bucket per run, shared by all test files.
  maxWorkers: 1,
  testTimeout: 30000,
};
