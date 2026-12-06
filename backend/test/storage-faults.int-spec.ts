import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { ConfigModule } from '../src/config/config.module';
import { FaultService, SimulatedFaultError, type Fault } from '../src/faults/fault.service';
import { StorageDeleteError, StorageWriteError } from '../src/storage/storage.errors';
import { StorageModule } from '../src/storage/storage.module';
import { StorageService } from '../src/storage/storage.service';
import { listKeys } from './harness';
import { putMany, rejection } from './harness/prototypes';

describe('B04-AK5: FaultService a simulace chyb úložiště', () => {
  let moduleRef: TestingModule;
  let storage: StorageService;
  let faults: FaultService;
  let a: string;
  let b: string;

  const write = (prototypeId: string) =>
    storage.writeFiles({ prototypeId, versionNumber: 1 }, [{ path: 'index.html', body: 'x' }]);

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, StorageModule],
    }).compile();
    storage = moduleRef.get(StorageService);
    faults = moduleRef.get(FaultService);
  });

  afterAll(() => moduleRef.close());

  beforeEach(() => {
    a = randomUUID();
    b = randomUUID();
  });

  describe('registrace', () => {
    it('isActive platí jen pro registrovanou chybu a jen do odregistrování', () => {
      const fault: Fault = { kind: 'write', prototypeId: a };
      const unregister = faults.register(fault);

      expect(faults.isActive(fault)).toBe(true);
      expect(faults.isActive({ kind: 'write', prototypeId: b })).toBe(false);
      expect(faults.isActive({ kind: 'delete', prototypeId: a })).toBe(false);
      expect(faults.isActive({ kind: 'serving', subdomain: a })).toBe(false);

      unregister();
      expect(faults.isActive(fault)).toBe(false);
    });

    it('subdoména se porovnává bez ohledu na velikost písmen', () => {
      const unregister = faults.register({ kind: 'serving', subdomain: 'Demo-Klient' });

      expect(faults.isActive({ kind: 'serving', subdomain: 'demo-klient' })).toBe(true);
      unregister();
    });

    it('registrace se sčítají a opakované odregistrování nesundá cizí registraci', () => {
      const fault: Fault = { kind: 'delete', prototypeId: a };
      const first = faults.register(fault);
      const second = faults.register(fault);

      first();
      first();
      expect(faults.isActive(fault)).toBe(true);

      second();
      expect(faults.isActive(fault)).toBe(false);
    });

    it('during s null nic neregistruje a vrátí výsledek funkce', async () => {
      expect(await faults.during(null, () => Promise.resolve(42))).toBe(42);
    });
  });

  describe('chyba zápisu (AK-27)', () => {
    it('zápis daného prototypu selže a nic nezapíše, jiný prototyp zapíše', async () => {
      const unregister = faults.register({ kind: 'write', prototypeId: a });
      try {
        const err = await rejection(write(a));

        expect(err).toBeInstanceOf(StorageWriteError);
        expect((err as StorageWriteError).cause).toBeInstanceOf(SimulatedFaultError);
        expect((err as StorageWriteError).writtenKeys).toEqual([]);
        expect(await listKeys(`${a}/`)).toEqual([]);

        expect(await write(b)).toEqual([`${b}/v1/index.html`]);
      } finally {
        unregister();
      }
    });

    it('po odregistrování zápis projde', async () => {
      faults.register({ kind: 'write', prototypeId: a })();

      expect(await write(a)).toEqual([`${a}/v1/index.html`]);
    });

    it('during: chyba platí jen po dobu funkce', async () => {
      const err = await faults.during({ kind: 'write', prototypeId: a }, () => rejection(write(a)));
      expect(err).toBeInstanceOf(StorageWriteError);

      expect(await write(a)).toEqual([`${a}/v1/index.html`]);
    });

    it('chyba zápisu nebrání mazání', async () => {
      await putMany([`${a}/v1/index.html`]);
      const unregister = faults.register({ kind: 'write', prototypeId: a });
      try {
        await storage.deletePrefix(a);
        expect(await listKeys(`${a}/`)).toEqual([]);
      } finally {
        unregister();
      }
    });
  });

  describe('chyba mazání (AK-26)', () => {
    beforeEach(async () => {
      await putMany([`${a}/v1/index.html`, `${a}/v2/index.html`, `${b}/v1/index.html`]);
    });

    it('smazání prefixu daného prototypu selže a nic nesmaže, jiný prototyp smaže', async () => {
      const unregister = faults.register({ kind: 'delete', prototypeId: a });
      try {
        const err = await rejection(storage.deletePrefix(a));

        expect(err).toBeInstanceOf(StorageDeleteError);
        expect((err as StorageDeleteError).cause).toBeInstanceOf(SimulatedFaultError);
        expect((await listKeys(`${a}/`)).sort()).toEqual([
          `${a}/v1/index.html`,
          `${a}/v2/index.html`,
        ]);

        await storage.deletePrefix(b);
        expect(await listKeys(`${b}/`)).toEqual([]);
      } finally {
        unregister();
      }
    });

    it('smazání zapsaných klíčů daného prototypu také selže', async () => {
      const unregister = faults.register({ kind: 'delete', prototypeId: a });
      try {
        const err = await rejection(storage.deleteKeys(a, [`${a}/v2/index.html`]));

        expect(err).toBeInstanceOf(StorageDeleteError);
        expect((err as StorageDeleteError).cause).toBeInstanceOf(SimulatedFaultError);
        expect(await listKeys(`${a}/v2/`)).toEqual([`${a}/v2/index.html`]);
      } finally {
        unregister();
      }
    });

    it('AK-26: po odregistrování opakované smazání projde', async () => {
      const unregister = faults.register({ kind: 'delete', prototypeId: a });
      await rejection(storage.deletePrefix(a));
      unregister();

      await storage.deletePrefix(a);
      expect(await listKeys(`${a}/`)).toEqual([]);
    });

    it('chyba mazání nebrání zápisu', async () => {
      const unregister = faults.register({ kind: 'delete', prototypeId: a });
      try {
        expect(await write(a)).toEqual([`${a}/v1/index.html`]);
      } finally {
        unregister();
      }
    });
  });
});
