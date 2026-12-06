import { getObjectText, listKeys, putObject } from './harness';

describe('Garage z docker compose', () => {
  it('B01-AK2: zápis a čtení objektu v testovacím bucketu', async () => {
    const key = 'b01/v1/index.html';
    await putObject(key, '<h1>Ahoj</h1>');

    expect(await getObjectText(key)).toBe('<h1>Ahoj</h1>');
    expect(await listKeys('b01/')).toEqual([key]);
  });

  it('harness: bucket je před každým testem prázdný', async () => {
    expect(await listKeys()).toEqual([]);
  });
});
