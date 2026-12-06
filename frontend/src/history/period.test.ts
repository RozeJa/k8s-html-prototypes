import { describe, expect, it } from 'vitest';
import { periodQuery } from './period';

describe('periodQuery', () => {
  it('rok pod 100 zůstane rokem, konstruktor Date by z něj udělal 19xx', () => {
    const { from, to } = periodQuery({ from: '0050-03-01', to: '0050-03-01' });

    for (const [iso, day] of [
      [from!, 1],
      [to!, 2],
    ] as const) {
      const date = new Date(iso);
      expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([50, 2, day, 0]);
    }
  });
});
