import { describe, expect, it } from 'vitest';
import { formatDateTime, formatSize, plural } from './format';

// Testy běží v Europe/Prague (vite.config.ts), čas se zobrazuje v místním čase uživatele.
describe('formatDateTime', () => {
  it('formátuje čas jako 1. 11. 2026 14:05', () => {
    expect(formatDateTime('2026-11-01T13:05:00Z')).toBe('1. 11. 2026 14:05');
  });

  it('počítá s letním časem', () => {
    expect(formatDateTime('2026-07-15T08:30:00Z')).toBe('15. 7. 2026 10:30');
  });

  // V mono sloupci pod sebou lícují jen hodiny stejné šířky (QE postřeh 9).
  it('hodiny i minuty doplňuje nulou', () => {
    expect(formatDateTime('2026-01-05T23:07:00Z')).toBe('6. 1. 2026 00:07');
    expect(formatDateTime('2026-11-01T08:05:00Z')).toBe('1. 11. 2026 09:05');
  });
});

describe('formatSize', () => {
  it.each([
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1,5 kB'],
    [13_002_342, '12,4 MB'],
    [1024 * 1024 * 1024, '1 GB'],
  ])('%i B -> %s', (bytes, expected) => {
    expect(formatSize(bytes)).toBe(expected);
  });

  it.each([
    [1023, '1023 B'],
    [1_048_570, '1 MB'],
    [1_073_741_000, '1 GB'],
    [1_048_064, '1023,5 kB'],
  ])('jednotku volí až po zaokrouhlení: %i B -> %s', (bytes, expected) => {
    expect(formatSize(bytes)).toBe(expected);
  });
});

describe('plural', () => {
  const changes = (n: number) => plural(n, 'změna', 'změny', 'změn');

  it('1 je v jednotném čísle', () => {
    expect(changes(1)).toBe('1 změna');
  });

  it.each([2, 3, 4])('%i má tvar pro 2 až 4', (n) => {
    expect(changes(n)).toBe(`${n} změny`);
  });

  it.each([0, 5, 11, 21, 22, 100])('%i má tvar pro 0 a 5 a víc', (n) => {
    expect(changes(n)).toBe(`${n} změn`);
  });

  it('funguje i pro přídavná jména v souhrnu historie', () => {
    expect(plural(1, 'neúspěšná', 'neúspěšné', 'neúspěšných')).toBe('1 neúspěšná');
    expect(plural(0, 'neúspěšná', 'neúspěšné', 'neúspěšných')).toBe('0 neúspěšných');
  });

  // Stejně jako souhrn chyb z backendu (`Intl.NumberFormat('cs-CZ')`): tisíce dělí U+00A0.
  it.each([
    [1000, '1\u00A0000 změn'],
    [1002, '1\u00A0002 změn'],
    [19_999, '19\u00A0999 změn'],
    [1_234_567, '1\u00A0234\u00A0567 změn'],
  ])('%i má oddělovač tisíců', (n, expected) => {
    expect(changes(n)).toBe(expected);
  });

  it.each([
    [999, '999 změn'],
    [151, '151 změn'],
  ])('%i pod tisíc zůstane bez oddělovače', (n, expected) => {
    expect(changes(n)).toBe(expected);
  });
});
