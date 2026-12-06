import type { NotificationResult } from '../../src/notifications/notification';

/** Asserts a `FAILED` result with a non-empty error and returns the error. */
export function expectFailed(result: NotificationResult): string {
  expect(result.status).toBe('FAILED');
  const error = result.status === 'FAILED' ? result.error : '';
  expect(error.trim()).not.toBe('');
  return error;
}
