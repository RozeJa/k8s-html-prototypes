import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArchiveChecker } from '../src/checks/archive-checker';
import type { CheckError } from '../src/checks/check-error';
import { ZipArchive } from '../src/checks/zip-archive';
import { loadConfig } from '../src/config/config';
import { buildZip, testEnv, type ZipContent } from './harness';
import {
  buildRawZip,
  centralEntrySize,
  extraField,
  unicodePathField,
  type RawZipEntry,
} from './harness/zip-raw';

const INDEX = '<!doctype html><title>Demo</title>';
const K3: CheckError = {
  rule: 'K3',
  file: null,
  message: 'V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.',
};
const k4 = (file: string): CheckError => ({
  rule: 'K4',
  file,
  message: `Soubor ${file} má nepovolenou příponu. Nahrajte sestavený prototyp.`,
});
const pad = (i: number) => String(i).padStart(3, '0');
const countNumber = new Intl.NumberFormat('cs-CZ');

// Garage on LMDB refuses keys over 511 B, minus the `<id>/v<n>/` prefix and a margin.
const MAX_KEY_BYTES = 400;
// Per entry: central header, a name of MAX_KEY_BYTES, extra fields and comment; plus ZIP64 records.
const directoryBudget = (entries: number) => entries * (46 + MAX_KEY_BYTES + 2048) + 76;
const DIRECTORY_TOO_BIG: CheckError = {
  rule: 'K2',
  file: null,
  message:
    'Seznam souborů v archivu je příliš velký: jména souborů smí mít nejvýš 400 bajtů a komentáře a doplňující pole položek nejvýš 2048 bajtů.',
};
const shortened = (path: string) => `${path.slice(0, 200)}…`;
const tooLong = (path: string): CheckError => ({
  rule: 'K6',
  file: shortened(path),
  message: `Cesta ${shortened(path)} je delší než 400 bajtů.`,
});

// The very module object zip-archive.ts calls, a namespace import would be a copy.
const yauzl = jest.requireActual<typeof import('yauzl')>('yauzl');

let dir: string;
let counter = 0;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'b07-checks-'));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

afterEach(() => jest.restoreAllMocks());

async function writeTemp(content: Buffer): Promise<string> {
  const path = join(dir, `upload-${++counter}.zip`);
  await writeFile(path, content);
  return path;
}

async function check(content: Buffer | Record<string, ZipContent>): Promise<CheckError[]> {
  const zip = Buffer.isBuffer(content) ? content : buildZip(content);
  return new ArchiveChecker(loadConfig(testEnv)).check(await writeTemp(zip));
}

async function entryPaths(zip: Buffer): Promise<string[]> {
  const archive = await ZipArchive.open(await writeTemp(zip));
  try {
    return (await archive.readEntries()).map((e) => e.path);
  } finally {
    archive.close();
  }
}

describe('B07 převzato z review B03 kolo 3', () => {
  describe('bod 1: kontrola vrátí nejvýš 100 chyb a souhrn zbylých (FR-07, NFR-04)', () => {
    const k4Files = (n: number) => {
      const files: Record<string, ZipContent> = { 'index.html': INDEX };
      for (let i = 0; i < n; i++) files[`src/f${pad(i)}.ts`] = 'x';
      return files;
    };
    const firstK4 = (n: number) => Array.from({ length: n }, (_, i) => k4(`src/f${pad(i)}.ts`));

    it('přesně 100 chyb se vrátí všechny a bez souhrnu', async () => {
      expect(await check(k4Files(100))).toEqual(firstK4(100));
    });

    // Review B07 kolo 1: a summary of one error would take the place of that very error.
    it('oprava review B07 kolo 1: 101 chyb se vrátí všechny a bez souhrnu', async () => {
      expect(await check(k4Files(101))).toEqual(firstK4(101));
    });

    it.each([
      [102, '… a další 2 chyby.'],
      [104, '… a další 4 chyby.'],
      [105, '… a dalších 5 chyb.'],
      [150, '… a dalších 50 chyb.'],
    ])('%i chyb: prvních 100 v obvyklém pořadí a souhrn „%s“', async (n, message) => {
      expect(await check(k4Files(n))).toEqual([
        ...firstK4(100),
        { rule: 'K4', file: null, message },
      ]);
    });

    it('souhrn nese pravidlo, které mezi vynechanými chybami převažuje', async () => {
      // 120 x K4 and 30 x K6: the first 100 are K4, of the 50 left out 30 are K6.
      const files = k4Files(120);
      for (let i = 0; i < 30; i++) files[`../d${pad(i)}.html`] = 'x';

      const errors = await check(files);

      expect(errors).toHaveLength(101);
      expect(errors.slice(0, 100)).toEqual(firstK4(100));
      expect(errors[100]).toEqual({ rule: 'K6', file: null, message: '… a dalších 50 chyb.' });
    });

    it('oprava review B07 kolo 1 bod 6: při shodě počtů vynechaných chyb nese souhrn dřívější pravidlo', async () => {
      // 110 x K4 and 10 x K6: the first 100 are K4, of the 20 left out 10 are K4 and 10 K6.
      const files = k4Files(110);
      for (let i = 0; i < 10; i++) files[`../d${pad(i)}.html`] = 'x';

      const errors = await check(files);

      expect(errors).toHaveLength(101);
      expect(errors[100]).toEqual({ rule: 'K4', file: null, message: '… a dalších 20 chyb.' });
    });

    it('oprava review B07 kolo 1 bod 1: evaluate vrátí i skutečný počet chyb', async () => {
      const checker = new ArchiveChecker(loadConfig(testEnv));
      const path = await writeTemp(buildZip(k4Files(150)));

      const { errors, total } = await checker.evaluate(path);

      expect(errors).toHaveLength(101);
      expect(total).toBe(150);
      expect(await checker.evaluate(await writeTemp(buildZip(k4Files(101))))).toEqual({
        errors: firstK4(101),
        total: 101,
      });
    });

    it('19 999 jmen s řídicím znakem (přes 60 000 chyb) dá 101 položek rychle a malou odpověď', async () => {
      // The archive of the review: 3 errors per name (K4, K5, K6) and every name twice (K6 duplicate).
      const entries: RawZipEntry[] = [{ name: 'index.html', data: INDEX }];
      for (let i = 0; i < 19_999; i++) {
        const id = String(Math.floor(i / 2)).padStart(6, '0');
        entries.push({ name: `${'\u0001'.repeat(290)}${id}.pem` });
      }
      const path = await writeTemp(buildRawZip(entries));

      const started = Date.now();
      const errors = await new ArchiveChecker(loadConfig(testEnv)).check(path);
      const elapsed = Date.now() - started;

      expect(errors).toHaveLength(101);
      expect(errors.slice(0, 100).every((e) => e.rule === 'K4')).toBe(true);
      // K4 19 999, K5 19 999, K6 19 999 control characters + 9 999 duplicates; 100 K4 are shown.
      expect(errors[100]).toEqual({
        rule: 'K6',
        file: null,
        message: `… a dalších ${countNumber.format(69_896)} chyb.`,
      });
      // JSON escapes each control character to 6 characters: 100 paths of 296 characters, each in
      // `file` and `message`, are about 360 kB; all 69 996 errors would be about 250 MB.
      expect(JSON.stringify(errors).length).toBeLessThan(400_000);
      expect(elapsed).toBeLessThan(15_000);
    }, 60_000);
  });

  describe('bod 2: jméno se čte jen z prvního pole Info-ZIP Unicode Path (0x7075)', () => {
    const raw = Buffer.from('raw.html');

    it('první pole se správným CRC jméno určí', async () => {
      const zip = buildRawZip([
        { name: raw, data: INDEX, extra: unicodePathField('index.html', raw) },
      ]);
      expect(await entryPaths(zip)).toEqual(['index.html']);
      expect(await check(zip)).toEqual([]);
    });

    it('druhé pole se nečte, i když jeho CRC sedí: platí jméno z hlavičky', async () => {
      const extra = Buffer.concat([
        unicodePathField('first.html', Buffer.from('jiné jméno')),
        unicodePathField('index.html', raw),
      ]);
      const zip = buildRawZip([{ name: raw, data: INDEX, extra }]);

      expect(await entryPaths(zip)).toEqual(['raw.html']);
      expect(await check(zip)).toEqual([K3]);
    });

    it('první pole s neznámou verzí: platí jméno z hlavičky, další pole se nečtou', async () => {
      const extra = Buffer.concat([
        unicodePathField('first.html', raw, 2),
        unicodePathField('index.html', raw),
      ]);
      const zip = buildRawZip([{ name: raw, data: INDEX, extra }]);

      expect(await entryPaths(zip)).toEqual(['raw.html']);
    });

    it('jiná pole před polem 0x7075 nevadí', async () => {
      const extra = Buffer.concat([
        extraField(0x5455, Buffer.from([1, 0, 0, 0, 0])),
        unicodePathField('index.html', raw),
      ]);
      const zip = buildRawZip([{ name: raw, data: INDEX, extra }]);

      expect(await entryPaths(zip)).toEqual(['index.html']);
    });
  });

  describe('bod 3: mez délky klíče je 400 B', () => {
    it('K4 u cesty s přesně 400 B hlásí celou cestu, 401 B je K6 se zkrácenou cestou', async () => {
      const max = `${'x'.repeat(397)}.ts`;
      const over = `${'x'.repeat(398)}.ts`;
      expect(Buffer.byteLength(max)).toBe(400);

      expect(await check({ 'index.html': INDEX, [max]: 'x' })).toEqual([k4(max)]);
      expect(await check({ 'index.html': INDEX, [over]: 'x' })).toEqual([tooLong(over)]);
    });

    it('klíč s 400 B se vejde do mezí S3 (prefix <uuid>/v<n>/ a 511 B Garage s LMDB)', () => {
      const prefix = '00000000-0000-4000-8000-000000000000/v65535/';
      expect(Buffer.byteLength(prefix) + MAX_KEY_BYTES).toBeLessThan(472);
    });
  });

  describe('bod 4: hranice rozpočtu centrálního adresáře', () => {
    // Pads the last entry with a comment so the directory has exactly `size` bytes.
    function zipWithDirectory(size: number): Buffer {
      const entries: RawZipEntry[] = [
        { name: 'index.html', data: INDEX },
        { name: 'a.js', data: '1' },
        { name: 'b.js', data: '2' },
      ];
      const used = entries.reduce((sum, e) => sum + centralEntrySize(e), 0);
      entries[2].comment = 'k'.repeat(size - used);
      const zip = buildRawZip(entries);
      expect(entries.reduce((sum, e) => sum + centralEntrySize(e), 0)).toBe(size);
      return zip;
    }

    it('adresář přesně na rozpočtu n × (46 + 400 + 2048) + 76 B projde', async () => {
      expect(await check(zipWithDirectory(directoryBudget(3)))).toEqual([]);
    });

    it('o bajt větší adresář dá jen K2 s hláškou o jménech, komentářích a doplňujících polích', async () => {
      expect(await check(zipWithDirectory(directoryBudget(3) + 1))).toEqual([DIRECTORY_TOO_BIG]);
    });

    it('položky se jmény po 400 B a polem Unicode Path se stejným jménem projdou', async () => {
      const entries: RawZipEntry[] = [{ name: 'index.html', data: INDEX }];
      for (let i = 0; i < 20; i++) {
        const name = Buffer.from(`${pad(i)}${'x'.repeat(394)}.js`);
        entries.push({ name, extra: unicodePathField(name.toString(), name) });
      }
      expect(await check(buildRawZip(entries))).toEqual([]);
    });
  });

  describe('bod 4: zkrácená cesta nerozdělí pár surogátů', () => {
    it('emoji, které začíná na 200. pozici, se vynechá celé', async () => {
      const file = `${'a'.repeat(199)}😀${'b'.repeat(300)}.html`;
      const errors = await check({ 'index.html': INDEX, [file]: 'x' });

      expect(errors).toEqual([
        {
          rule: 'K6',
          file: `${'a'.repeat(199)}…`,
          message: `Cesta ${'a'.repeat(199)}… je delší než 400 bajtů.`,
        },
      ]);
    });

    it('emoji, které se do 200 znaků vejde celé, zůstane', async () => {
      const file = `${'a'.repeat(198)}😀${'b'.repeat(300)}.html`;
      const [error] = await check({ 'index.html': INDEX, [file]: 'x' });

      expect(error.file).toBe(`${'a'.repeat(198)}😀…`);
    });
  });

  describe('bod 5: offset adresáře z interního readEntryCursor yauzl se ověřuje', () => {
    function breakReadEntryCursor(value: unknown): void {
      const open = yauzl.openPromise;
      jest.spyOn(yauzl, 'openPromise').mockImplementation(async (path, options) => {
        const zip = await open(path, options);
        (zip as unknown as { readEntryCursor: unknown }).readEntryCursor = value;
        return zip;
      });
    }

    it.each([undefined, '0', null])(
      'ZipArchive.open odmítne, když readEntryCursor je %p',
      async (value) => {
        breakReadEntryCursor(value);
        const path = await writeTemp(buildZip({ 'index.html': INDEX }));

        await expect(ZipArchive.open(path)).rejects.toThrow(/readEntryCursor/);
      },
    );

    it('kontrola pak skončí výjimkou (chyba serveru), ne chybou K1', async () => {
      breakReadEntryCursor(undefined);
      const path = await writeTemp(buildZip({ 'index.html': INDEX }));

      await expect(new ArchiveChecker(loadConfig(testEnv)).check(path)).rejects.toThrow(
        /readEntryCursor/,
      );
    });
  });
});
