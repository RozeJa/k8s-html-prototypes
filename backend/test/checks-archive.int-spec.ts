import { readdirSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArchiveChecker } from '../src/checks/archive-checker';
import { ZipArchive } from '../src/checks/zip-archive';
import type { CheckError } from '../src/checks/check-error';
import { SubdomainChecker } from '../src/checks/subdomain-checker';
import { loadConfig } from '../src/config/config';
import { buildZip, testEnv, testPrisma, type ZipContent } from './harness';
import { patchEntry, withComment, withDeclaredSize, withEntryCount } from './harness/zip-patch';

const MB = 1024 ** 2;
const GB = 1024 * MB;
const K1_MESSAGE = 'Soubor není platný archiv ZIP.';
const K2_MESSAGE = 'Archiv nebo jeho rozbalený obsah je větší než 1 GB.';
const K3_MESSAGE = 'V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.';
const k4 = (file: string): CheckError => ({
  rule: 'K4',
  file,
  message: `Soubor ${file} má nepovolenou příponu. Nahrajte sestavený prototyp.`,
});
const k5File = (file: string): CheckError => ({
  rule: 'K5',
  file,
  message: `Archiv obsahuje zakázaný soubor ${file}.`,
});
const k5Folder = (folder: string): CheckError => ({
  rule: 'K5',
  file: folder,
  message: `Archiv obsahuje zakázanou složku ${folder}.`,
});
const k1Only = [{ rule: 'K1', file: null, message: K1_MESSAGE }];
const tooManyEntries = (limit: string): CheckError => ({
  rule: 'K2',
  file: null,
  message: `Archiv obsahuje víc než ${limit} položek.`,
});

/** Paths over 400 B are reported as their first 200 characters and an ellipsis (B07, review B03 round 3). */
const shortened = (path: string) => `${path.slice(0, 200)}…`;
const tooLongError = (path: string): CheckError => ({
  rule: 'K6',
  file: shortened(path),
  message: `Cesta ${shortened(path)} je delší než 400 bajtů.`,
});

// RAR 5 signature followed by junk: what a renamed .rar looks like.
const RAR = Buffer.concat([
  Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]),
  Buffer.alloc(512, 7),
]);

const INDEX = '<!doctype html><title>Demo</title>';
const validFiles: Record<string, ZipContent> = {
  'index.html': INDEX,
  'css/style.css': 'body { margin: 0 }',
  'js/app.js': 'console.log(1)',
};

let dir: string;
let counter = 0;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'b03-checks-'));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function writeTemp(content: Buffer): Promise<string> {
  const path = join(dir, `upload-${++counter}.zip`);
  await writeFile(path, content);
  return path;
}

function checker(env: Record<string, string> = {}): ArchiveChecker {
  return new ArchiveChecker(loadConfig({ ...testEnv, ...env }));
}

async function check(
  content: Buffer | Record<string, ZipContent>,
  env: Record<string, string> = {},
): Promise<CheckError[]> {
  const zip = Buffer.isBuffer(content) ? content : buildZip(content);
  return checker(env).check(await writeTemp(zip));
}

describe('SVC-01 kontrola archivu: platný archiv', () => {
  it('platný archiv projde bez chyb', async () => {
    expect(
      await check({
        ...validFiles,
        'about.HTML': INDEX,
        'img/': { dir: true },
        'img/LOGO.PNG': new Uint8Array([1, 2, 3]),
        'docs/index.html': INDEX,
        'docs/notes..v2.txt': 'tečky uvnitř názvu nejsou segment ..',
        'obrázky/čeština.svg': '<svg/>',
      }),
    ).toEqual([]);
  });
});

describe('K1 platný ZIP', () => {
  it('AK-29: RAR přejmenovaný na .zip dá jen K1', async () => {
    expect(await check(RAR)).toEqual([{ rule: 'K1', file: null, message: K1_MESSAGE }]);
  });

  it.each([
    ['prázdný soubor', Buffer.alloc(0)],
    ['textový soubor', Buffer.from('tohle není zip\n')],
    ['useknutý ZIP bez koncového záznamu', buildZip(validFiles).subarray(0, -30)],
  ])('K1: %s', async (_name, content) => {
    expect(await check(content)).toEqual([{ rule: 'K1', file: null, message: K1_MESSAGE }]);
  });

  it('K1: poškozený centrální adresář', async () => {
    const zip = buildZip(validFiles);
    // The central directory offset now points at a local header.
    zip.writeUInt32LE(0, zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16);
    expect(await check(zip)).toEqual([{ rule: 'K1', file: null, message: K1_MESSAGE }]);
  });

  it('AK-29: když K1 neprojde, K2 se nevyhodnotí ani u souboru nad limitem', async () => {
    expect(await check(RAR, { MAX_ARCHIVE_BYTES: '100' })).toEqual([
      { rule: 'K1', file: null, message: K1_MESSAGE },
    ]);
  });

  it('AK-29: RAR a subdoména Demo_Klient dají najednou K1 a S1', async () => {
    const config = loadConfig(testEnv);
    const errors = [
      ...(await new SubdomainChecker(config, testPrisma).check('Demo_Klient')),
      ...(await new ArchiveChecker(config).check(await writeTemp(RAR))),
    ];
    expect(errors.map((e) => e.rule)).toEqual(['S1', 'K1']);
  });
});

describe('K2 velikost archivu a rozbaleného obsahu', () => {
  it('AK-09 a: archiv větší než limit z konfigurace dá jen K2', async () => {
    // Many tiny entries with long names: the file is large, the declared content is not.
    const files: Record<string, ZipContent> = { 'index.html': INDEX };
    for (let i = 0; i < 60; i++) files[`assets/${'a'.repeat(100)}-${i}.txt`] = 'x';
    const zip = buildZip(files);
    const limit = 4096;
    expect(zip.length).toBeGreaterThan(limit);

    expect(await check(zip, { MAX_ARCHIVE_BYTES: String(limit) })).toEqual([
      expect.objectContaining({ rule: 'K2', file: null }),
    ]);
  });

  it('AK-09 b: malý archiv s rozbaleným obsahem nad limitem z konfigurace dá jen K2', async () => {
    const zip = buildZip({ ...validFiles, 'data.txt': 'x'.repeat(200_000) });
    const limit = 100_000;
    expect(zip.length).toBeLessThan(limit);

    expect(await check(zip, { MAX_ARCHIVE_BYTES: String(limit) })).toEqual([
      expect.objectContaining({ rule: 'K2', file: null }),
    ]);
  });

  it('AK-09 b: deklarovaný rozbalený obsah 1,5 GB při výchozím limitu 1 GB dá K2 s hláškou ze zadání', async () => {
    const zip = withDeclaredSize(
      buildZip({ ...validFiles, 'video.mp4': 'x' }),
      'video.mp4',
      1.5 * GB,
    );
    expect(await check(zip)).toEqual([{ rule: 'K2', file: null, message: K2_MESSAGE }]);
  });

  it('K2: sčítají se deklarované velikosti všech souborů (2 x 600 MB)', async () => {
    let zip = buildZip({ ...validFiles, 'a.mp4': 'x', 'b.mp4': 'y' });
    zip = withDeclaredSize(zip, 'a.mp4', 600 * MB);
    zip = withDeclaredSize(zip, 'b.mp4', 600 * MB);
    expect(await check(zip)).toEqual([{ rule: 'K2', file: null, message: K2_MESSAGE }]);
  });

  it('K2: rozbalený obsah přesně na limitu projde, o bajt víc ne', async () => {
    const limit = { MAX_ARCHIVE_BYTES: '10000' };
    expect(
      await check({ 'index.html': 'x'.repeat(5000), 'a.txt': 'y'.repeat(5000) }, limit),
    ).toEqual([]);
    expect(
      await check({ 'index.html': 'x'.repeat(5000), 'a.txt': 'y'.repeat(5001) }, limit),
    ).toEqual([expect.objectContaining({ rule: 'K2' })]);
  });

  it('K2: archiv přesně na limitu projde, o bajt menší limit ne', async () => {
    const zip = buildZip(validFiles);
    expect(await check(zip, { MAX_ARCHIVE_BYTES: String(zip.length) })).toEqual([]);
    expect(await check(zip, { MAX_ARCHIVE_BYTES: String(zip.length - 1) })).toEqual([
      expect.objectContaining({ rule: 'K2' }),
    ]);
  });
});

describe('K3 index.html v kořeni', () => {
  it('AK-06: archiv jen s projekt/index.html dá jen K3 s radou zabalit obsah složky', async () => {
    expect(await check({ 'projekt/': { dir: true }, 'projekt/index.html': INDEX })).toEqual([
      { rule: 'K3', file: null, message: K3_MESSAGE },
    ]);
  });

  it.each(['INDEX.HTML', 'Index.html', 'index.htm'])(
    'K3: %s v kořeni nestačí, velikost písmen se rozlišuje',
    async (name) => {
      expect(await check({ [name]: INDEX })).toEqual([
        { rule: 'K3', file: null, message: K3_MESSAGE },
      ]);
    },
  );

  it('K3: prázdný archiv', async () => {
    expect(await check({})).toEqual([{ rule: 'K3', file: null, message: K3_MESSAGE }]);
  });
});

describe('K4 povolené přípony', () => {
  it('AK-08: archiv navíc se src/app.ts dá jen K4 se jménem souboru', async () => {
    expect(await check({ ...validFiles, 'src/app.ts': 'export {}' })).toEqual([k4('src/app.ts')]);
  });

  it('K4: soubor bez přípony, s neznámou příponou nebo končící tečkou neprojde, adresáře se nekontrolují', async () => {
    expect(
      await check({
        ...validFiles,
        'assets/': { dir: true },
        README: 'x',
        '.htaccess': 'x',
        'dist/bundle.tar.gz': 'x',
        'dist/soubor.': 'x',
      }),
    ).toEqual([k4('.htaccess'), k4('README'), k4('dist/bundle.tar.gz'), k4('dist/soubor.')]);
  });

  it('K4: seznam přípon je z konfigurace (ALLOWED_EXTENSIONS)', async () => {
    expect(
      await check({ ...validFiles, 'src/app.ts': 'export {}' }, { ALLOWED_EXTENSIONS: 'html TS' }),
    ).toEqual([k4('css/style.css'), k4('js/app.js')]);
  });

  it('K4: jméno s diakritikou se hlásí čitelně', async () => {
    expect(await check({ ...validFiles, 'src/čeština.ts': 'x' })).toEqual([k4('src/čeština.ts')]);
  });
});

describe('K5 zakázané soubory a složky', () => {
  it('AK-07: .env a node_modules/x.js dají přesně tři chyby: K5 .env, K5 node_modules/, K4 .env', async () => {
    expect(await check({ ...validFiles, '.env': 'SECRET=1', 'node_modules/x.js': 'x' })).toEqual([
      k4('.env'),
      k5File('.env'),
      k5Folder('node_modules/'),
    ]);
  });

  it.each([
    '.env',
    '.env.local',
    'config/.env.production',
    'certs/server.pem',
    'server.key',
    'cert.p12',
    'cert.pfx',
    'id_rsa',
    'home/.ssh/id_rsa.pub',
    'SERVER.PEM',
  ])('K5: %s v libovolné hloubce', async (file) => {
    const errors = await check({ ...validFiles, [file]: 'tajné' });
    expect(errors.filter((e) => e.rule === 'K5')).toEqual([k5File(file)]);
  });

  it('K5: za složku .git/ jedna chyba, soubory v ní se dál nekontrolují', async () => {
    expect(
      await check({
        ...validFiles,
        '.git/': { dir: true },
        '.git/HEAD': 'ref: refs/heads/main',
        '.git/objects/ab/cdef0123': 'x',
      }),
    ).toEqual([k5Folder('.git/')]);
  });

  it('K5: vnořená node_modules se hlásí celou cestou, každá složka jednou', async () => {
    expect(
      await check({
        ...validFiles,
        'app/node_modules/lib/index.js': 'x',
        'app/node_modules/lib/node_modules/dep/a.js': 'x',
        'app/node_modules/x.js': 'x',
        'tools/node_modules/y.js': 'x',
      }),
    ).toEqual([k5Folder('app/node_modules/'), k5Folder('tools/node_modules/')]);
  });

  it('K5: i prázdná zakázaná složka', async () => {
    expect(await check({ ...validFiles, 'node_modules/': { dir: true } })).toEqual([
      k5Folder('node_modules/'),
    ]);
  });
});

describe('K6 nebezpečné cesty', () => {
  it('AK-10: archiv navíc s ../index.html dá jen K6', async () => {
    expect(await check({ ...validFiles, '../index.html': INDEX })).toEqual([
      { rule: 'K6', file: '../index.html', message: 'Neplatná cesta ../index.html.' },
    ]);
  });

  it.each(['assets/../../mimo.html', '/etc/mimo.html'])('K6: cesta %s', async (file) => {
    expect(await check({ ...validFiles, [file]: 'x' })).toEqual([
      expect.objectContaining({ rule: 'K6', file }),
    ]);
  });

  it('K6: symbolický odkaz', async () => {
    expect(await check({ ...validFiles, 'link.html': { symlink: '/etc/passwd' } })).toEqual([
      expect.objectContaining({ rule: 'K6', file: 'link.html' }),
    ]);
  });
});

describe('Zpětná lomítka ze ZIPů z Windows jsou oddělovač cesty', () => {
  it('css\\style.css projde', async () => {
    expect(await check({ 'index.html': INDEX, 'css\\style.css': 'x' })).toEqual([]);
  });

  it('projekt\\index.html není v kořeni (K3)', async () => {
    expect(await check({ 'projekt\\index.html': INDEX })).toEqual([
      { rule: 'K3', file: null, message: K3_MESSAGE },
    ]);
  });

  it('..\\mimo.html je K6 a hlásí se s lomítkem', async () => {
    expect(await check({ ...validFiles, '..\\mimo.html': 'x' })).toEqual([
      { rule: 'K6', file: '../mimo.html', message: 'Neplatná cesta ../mimo.html.' },
    ]);
  });

  it('node_modules\\x.js je K5 u složky node_modules/', async () => {
    expect(await check({ ...validFiles, 'node_modules\\x.js': 'x' })).toEqual([
      k5Folder('node_modules/'),
    ]);
  });
});

describe('Pořadí chyb', () => {
  const files: Record<string, ZipContent> = {
    'src/b.ts': 'x',
    '../a.html': 'x',
    'node_modules/x.js': 'x',
    README: 'x',
    '.env': 'x',
    'a.ts': 'x',
  };
  const expected = [
    expect.objectContaining({ rule: 'K3' }),
    k4('.env'),
    k4('README'),
    k4('a.ts'),
    k4('src/b.ts'),
    k5File('.env'),
    k5Folder('node_modules/'),
    expect.objectContaining({ rule: 'K6', file: '../a.html' }),
  ];

  it('podle pravidla, v rámci pravidla podle cesty, nezávisle na pořadí v archivu', async () => {
    expect(await check(files)).toEqual(expected);
    expect(await check(Object.fromEntries(Object.entries(files).reverse()))).toEqual(expected);
  });
});

describe('Oprava po review B03', () => {
  describe('K2 počet položek (MAX_ARCHIVE_ENTRIES)', () => {
    const six = {
      'index.html': INDEX,
      'a.txt': 'x',
      'b.txt': 'x',
      'c.txt': 'x',
      'd.txt': 'x',
      'e.txt': 'x',
    };

    it('K2: archiv s víc položkami, než je limit z konfigurace, dá jen K2 s hláškou o počtu', async () => {
      // Missing index.html, a forbidden file and a bad path: the other rules are not evaluated.
      const files: Record<string, ZipContent> = {
        'a.txt': 'x',
        '.env': 'x',
        '../x.html': 'x',
        'b.ts': 'x',
        'c/': { dir: true },
        'd.txt': 'x',
      };
      expect(await check(files, { MAX_ARCHIVE_ENTRIES: '5' })).toEqual([tooManyEntries('5')]);
    });

    it('K2: počet položek přesně na limitu projde, adresáře se počítají', async () => {
      expect(await check({ ...six }, { MAX_ARCHIVE_ENTRIES: '6' })).toEqual([]);
      expect(await check({ ...six, 'img/': { dir: true } }, { MAX_ARCHIVE_ENTRIES: '6' })).toEqual([
        tooManyEntries('6'),
      ]);
    });

    it('K2: počet se zjistí z koncového záznamu dřív, než se čte centrální adresář', async () => {
      // The directory has one entry, reading 65 535 would fail with K1.
      const zip = withEntryCount(buildZip({ 'index.html': INDEX }), 0xffff);
      expect(await check(zip)).toEqual([tooManyEntries('20 000')]);
    });

    it('K2: výchozí limit je 20 000 položek', async () => {
      const files: Record<string, ZipContent> = { 'index.html': INDEX };
      for (let i = 1; i < 20_000; i++) files[`${i}.js`] = '';
      const atLimit = buildZip(files);
      expect(await check(atLimit)).toEqual([]);
      files['20000.js'] = '';
      expect(await check(buildZip(files))).toEqual([tooManyEntries('20 000')]);
    }, 60_000);

    it('K1 má přednost i před limitem počtu položek', async () => {
      expect(await check(RAR, { MAX_ARCHIVE_ENTRIES: '0' })).toEqual(k1Only);
    });
  });

  describe('K1 položky, které portál nerozbalí (Q-B03-4)', () => {
    it.each([
      ['šifrovaná položka', { flags: 1 }],
      ['silné šifrování', { flags: 0x41 }],
      ['nepodporovaná komprese bzip2', { compressionMethod: 12 }],
    ])('K1: %s', async (_name, patch) => {
      const zip = patchEntry(buildZip({ ...validFiles, 'a.html': INDEX }), 'a.html', patch);
      expect(await check(zip)).toEqual(k1Only);
    });
  });

  describe('K1 lokální hlavička každé položky', () => {
    it.each([
      ['mimo soubor', 0x7fffffff],
      ['na místě, kde není lokální hlavička', 1],
    ])('K1: offset lokální hlavičky %s', async (_name, localHeaderOffset) => {
      const zip = patchEntry(buildZip(validFiles), 'js/app.js', { localHeaderOffset });
      expect(await check(zip)).toEqual(k1Only);
    });

    it('K1: data položky přesahují konec souboru', async () => {
      const zip = buildZip(validFiles);
      const patched = patchEntry(zip, 'js/app.js', { compressedSize: zip.length });
      expect(await check(patched)).toEqual(k1Only);
    });
  });

  describe('K6 řídicí znaky a délka cesty', () => {
    const control = (file: string): CheckError => ({
      rule: 'K6',
      file,
      message: `Cesta ${file} obsahuje řídicí znak.`,
    });
    // Review round 2: a long path is reported shortened, see tooLongError. B07 lowered the limit to 400 B.
    const tooLong = (path: string): CheckError => tooLongError(path);

    // fflate sets the UTF-8 flag only for non-ASCII names, hence the č.
    it.each(['č\nb.html', 'x\u0000.html', 'tab\tč.html', 'del\u007fč.html', 'dir\u001fč/x.html'])(
      'K6: řídicí znak v cestě %j',
      async (file) => {
        expect(await check({ ...validFiles, [file]: 'x' })).toEqual([control(file)]);
      },
    );

    it('K6: řídicí znak i v záznamu adresáře', async () => {
      expect(await check({ ...validFiles, 'č\rb/': { dir: true } })).toEqual([control('č\rb/')]);
    });

    it('K6: jméno bez příznaku UTF-8 se čte v CP437, kde bajt 0x0A je znak ◙ a projde', async () => {
      expect(await check({ ...validFiles, 'a\nb.html': 'x' })).toEqual([]);
    });

    it('K6: znaky mimo řídicí (mezera, ~, diakritika, U+0080) projdou', async () => {
      expect(
        await check({ ...validFiles, 'a b~č.html': 'x', 'x\u0080y.html': 'x', 'ž/ň.txt': 'x' }),
      ).toEqual([]);
    });

    it('K6: cesta s 400 B UTF-8 projde, 401 B ne', async () => {
      const max = `${'x'.repeat(395)}.html`;
      const over = `${'x'.repeat(396)}.html`;
      expect(Buffer.byteLength(max)).toBe(400);
      expect(await check({ ...validFiles, [max]: 'x' })).toEqual([]);
      expect(await check({ ...validFiles, [over]: 'x' })).toEqual([tooLong(over)]);
    });

    it('K6: délka se měří v bajtech UTF-8, ne ve znacích', async () => {
      const file = `${'č'.repeat(198)}.html`;
      expect(file.length).toBeLessThan(400);
      expect(await check({ ...validFiles, [file]: 'x' })).toEqual([tooLong(file)]);
    });

    it('K6: dlouhá cesta složená z mnoha složek', async () => {
      const file = `${'a/'.repeat(600)}x.html`;
      expect(await check({ ...validFiles, [file]: 'x' })).toEqual([tooLong(file)]);
    });
  });

  describe('K6 soubory se stejnou cestou po normalizaci', () => {
    const duplicate = (file: string): CheckError => ({
      rule: 'K6',
      file,
      message: `Archiv obsahuje soubor ${file} vícekrát.`,
    });

    it('K6: index.html dvakrát', async () => {
      const zip = patchEntry(
        buildZip({ ...validFiles, 'indey.html': 'jiný obsah' }),
        'indey.html',
        { rename: 'index.html' },
      );
      expect(await check(zip)).toEqual([duplicate('index.html')]);
    });

    it.each([
      ['a//b.html', 'a/b.html', 'a/b.html'],
      ['./index.html', 'index.html', 'index.html'],
      ['css\\style.css', 'css/style.css', 'css/style.css'],
    ])('K6: %s a %s', async (first, second, key) => {
      expect(await check({ ...validFiles, [first]: 'x', [second]: 'y' })).toEqual([duplicate(key)]);
    });

    it('K6: trojice se hlásí jednou, soubory lišící se velikostí písmen nejsou duplicita', async () => {
      expect(
        await check({
          ...validFiles,
          'a.html': 'x',
          './a.html': 'y',
          './/a.html': 'z',
          'A.html': 'x',
          'a.HTML': 'x',
        }),
      ).toEqual([duplicate('a.html')]);
    });

    it('K6: opakovaný záznam adresáře duplicitou není', async () => {
      expect(
        await check({ ...validFiles, 'img/': { dir: true }, './img/': { dir: true } }),
      ).toEqual([]);
    });
  });

  describe('K6 symbolický odkaz a unixová práva', () => {
    it('K6: symbolický odkaz z OS X (hostitel 19)', async () => {
      expect(
        await check({ ...validFiles, 'link.html': { symlink: '/etc/passwd', os: 19 } }),
      ).toEqual([expect.objectContaining({ rule: 'K6', file: 'link.html' })]);
    });

    it('K6: u hostitele bez unixových práv (MS-DOS) horní bity atributů nic neznamenají', async () => {
      expect(await check({ ...validFiles, 'link.html': { symlink: 'obsah', os: 0 } })).toEqual([]);
    });

    it('běžný ZIP z Linuxu s právy souborů a adresářů projde', async () => {
      expect(
        await check({
          'index.html': { data: INDEX, mode: 0o100644 },
          'js/': { dir: true, mode: 0o040755 },
          'js/app.js': { data: 'x', mode: 0o100755 },
          'css/style.css': { data: 'x', mode: 0o100600 },
        }),
      ).toEqual([]);
    });
  });

  describe('K3 a normalizace cesty', () => {
    it('K3: ./index.html je v kořeni', async () => {
      expect(await check({ './index.html': INDEX })).toEqual([]);
    });

    it('K3: adresář index.html/ nestačí', async () => {
      expect(await check({ 'index.html/': { dir: true }, 'index.html/a.html': INDEX })).toEqual([
        { rule: 'K3', file: null, message: K3_MESSAGE },
      ]);
    });
  });

  describe('K5 doplnění', () => {
    it.each([
      ['.GIT/config.txt', '.GIT/'],
      ['Node_Modules/x.js', 'Node_Modules/'],
      ['web/NODE_MODULES/', 'web/NODE_MODULES/'],
    ])('K5: %s bez ohledu na velikost písmen dá složku %s', async (file, folder) => {
      const content: ZipContent = file.endsWith('/') ? { dir: true } : 'x';
      expect(await check({ ...validFiles, [file]: content })).toEqual([k5Folder(folder)]);
    });

    it.each([
      ['.env/config.json', '.env/'],
      ['app/.env.d/a.json', 'app/.env.d/'],
      ['.ENV.local/a.txt', '.ENV.local/'],
      ['id_rsa.backup/a.txt', 'id_rsa.backup/'],
      ['certs.pem/a.txt', 'certs.pem/'],
    ])('K5 (Q-B03-1): souborový vzor platí i pro složku, %s dá složku %s', async (file, folder) => {
      expect(await check({ ...validFiles, [file]: 'tajné' })).toEqual([k5Folder(folder)]);
    });

    it('K5: prázdná složka .env/', async () => {
      expect(await check({ ...validFiles, '.env/': { dir: true } })).toEqual([k5Folder('.env/')]);
    });

    it('K5: jména, která vzorům jen podobají, projdou', async () => {
      expect(
        await check({
          ...validFiles,
          'environment.js': 'x',
          'my_id_rsa.txt': 'x',
          'dotenv.js': 'x',
          'a.env.js': 'x',
          'pem.txt': 'x',
          'keys/readme.txt': 'x',
          'git/a.txt': 'x',
          'my_node_modules/a.js': 'x',
        }),
      ).toEqual([]);
    });

    it.each(['node_modules', '.git'])(
      'K5: soubor %s není zakázaná složka, jen K4',
      async (file) => {
        expect(await check({ ...validFiles, [file]: 'x' })).toEqual([k4(file)]);
      },
    );
  });

  describe('ZipArchive pro B07 (čtení bez raw položky yauzl)', () => {
    async function readAll(zip: Buffer): Promise<Record<string, string>> {
      const archive = await ZipArchive.open(await writeTemp(zip));
      try {
        const out: Record<string, string> = {};
        for (const entry of await archive.readEntries()) {
          if (entry.isDirectory) continue;
          const chunks: Buffer[] = [];
          for await (const chunk of await archive.openReadStream(entry))
            chunks.push(chunk as Buffer);
          out[entry.key] = Buffer.concat(chunks).toString();
        }
        return out;
      } finally {
        archive.close();
      }
    }

    it('vrátí obsah komprimovaných i nekomprimovaných položek pod normalizovaným klíčem', async () => {
      const big = 'abc'.repeat(10_000);
      const zip = buildZip({
        'index.html': INDEX,
        './css//a.css': big,
        'stored.txt': { data: big, level: 0 },
        'img/': { dir: true },
      });
      const archive = await ZipArchive.open(await writeTemp(zip));
      const entries = await archive.readEntries().finally(() => archive.close());
      expect(entries.filter((e) => !e.isDirectory).map((e) => [e.key, e.deflated])).toEqual([
        ['index.html', true],
        ['css/a.css', true],
        ['stored.txt', false],
      ]);
      expect(await readAll(zip)).toEqual({
        'index.html': INDEX,
        'css/a.css': big,
        'stored.txt': big,
      });
    });

    it('rozbalení, které nesouhlasí s deklarovanou velikostí, skončí chybou', async () => {
      const zip = withDeclaredSize(buildZip({ 'index.html': 'x'.repeat(1000) }), 'index.html', 10);
      await expect(readAll(zip)).rejects.toThrow();
    });

    it('šifrovanou položku odmítne číst', async () => {
      const zip = patchEntry(buildZip({ 'index.html': INDEX }), 'index.html', { flags: 1 });
      await expect(readAll(zip)).rejects.toThrow(/not decodable/);
    });
  });
});

describe('Oprava po review B03 kolo 2', () => {
  describe('K6 dlouhá jména se hlásí hned při čtení a zkráceně', () => {
    it('K6: jméno delší než 400 B se hlásí zkrácené na 200 znaků a …', async () => {
      const file = `${'dlouhé-jméno-'.repeat(400)}.html`;
      const errors = await check({ ...validFiles, [file]: 'x' });
      expect(errors).toEqual([tooLongError(file)]);
      expect(errors[0].file).toHaveLength(201);
    });

    it('K6: dlouhé jméno nejde do dalších pravidel (K4, K5, duplicita)', async () => {
      const long = `${'a'.repeat(2000)}.ts`;
      const secret = `.env${'b'.repeat(2000)}`;
      const inGit = `.git/${'c'.repeat(2000)}.html`;
      expect(
        await check({
          ...validFiles,
          [long]: 'x',
          [`./${long}`]: 'y',
          [secret]: 'x',
          [inGit]: 'x',
        }),
      ).toEqual(
        sortErrorsLikeChecker([
          tooLongError(long),
          tooLongError(`./${long}`),
          tooLongError(secret),
          tooLongError(inGit),
        ]),
      );
    });

    it('K6: hranice 400 B se počítá z klíče, ./ a // se nezapočítají', async () => {
      const key = `dir/${'x'.repeat(391)}.html`;
      expect(Buffer.byteLength(key)).toBe(400);
      const keyOver = `dir/${'x'.repeat(392)}.html`;
      expect(
        await check({ ...validFiles, [`./${key}`]: 'x', [key.replace('dir/', 'dir//')]: 'y' }),
      ).toEqual([{ rule: 'K6', file: key, message: `Archiv obsahuje soubor ${key} vícekrát.` }]);
      expect(await check({ ...validFiles, [`./${keyOver}`]: 'x' })).toEqual([
        tooLongError(`./${keyOver}`),
      ]);
      expect(await check({ ...validFiles, [key.replace('dir/', './dir//')]: 'x' })).toEqual([]);
    });

    it('K6: tisíce jmen po 17 000 znacích (stejná délka) doběhnou rychle a odpověď zůstane malá', async () => {
      // V8 hashes strings over 16 383 characters by length only, a Set of such names is quadratic.
      const files: Record<string, ZipContent> = { 'index.html': INDEX };
      // 2000 long names keep the directory within the budget lowered to 400 B names in B07.
      const longCount = 2000;
      for (let i = 0; i < longCount; i++) {
        const suffix = `-${String(i).padStart(4, '0')}.html`;
        files[`${'a'.repeat(17_000 - suffix.length)}${suffix}`] = '';
      }
      // Short entries keep the directory within the per entry budget.
      for (let i = 0; i < 15_000; i++) files[`s/${i}.js`] = '';
      const path = await writeTemp(buildZip(files));

      const started = Date.now();
      const errors = await checker().check(path);
      const elapsed = Date.now() - started;

      expect(elapsed).toBeLessThan(5000);
      // B07: at most 100 errors and a summary of the rest.
      expect(errors).toHaveLength(101);
      expect(errors.slice(0, 100).every((e) => e.rule === 'K6' && e.file?.length === 201)).toBe(
        true,
      );
      expect(errors[100]).toEqual({
        rule: 'K6',
        file: null,
        message: `… a dalších ${new Intl.NumberFormat('cs-CZ').format(longCount - 100)} chyb.`,
      });
      expect(JSON.stringify(errors).length).toBeLessThan(101 * 600);
    }, 120_000);
  });

  describe('K2 centrální adresář větší, než odpovídá počtu položek', () => {
    const directoryTooBig: CheckError = {
      rule: 'K2',
      file: null,
      message:
        'Seznam souborů v archivu je příliš velký: jména souborů smí mít nejvýš 400 bajtů a komentáře a doplňující pole položek nejvýš 2048 bajtů.',
    };

    it('K2: archiv se třemi položkami a adresářem přes 10 kB dá jen K2, další pravidla se nevyhodnotí', async () => {
      // Without index.html and with forbidden names: only the K2 error is reported.
      expect(
        await check({
          [`${'a'.repeat(5000)}.ts`]: 'x',
          [`.env${'b'.repeat(5000)}`]: 'x',
          'c.ts': 'x',
        }),
      ).toEqual([directoryTooBig]);
    });

    it('K2: komentář archivu se do adresáře nepočítá', async () => {
      expect(
        await check(withComment(buildZip({ 'index.html': INDEX }), 'k'.repeat(60_000))),
      ).toEqual([]);
    });

    it('K2: položky s 400 B jmény a běžnými poli navíc projdou', async () => {
      const files: Record<string, ZipContent> = { 'index.html': INDEX };
      for (let i = 0; i < 20; i++) files[`${String(i).padStart(4, '0')}${'x'.repeat(393)}.js`] = '';
      expect(await check(files)).toEqual([]);
    });
  });

  describe('K6 znaky mimo XML 1.0 (DeleteObjects v Garage je neunese)', () => {
    const invalidChar = (file: string): CheckError => ({
      rule: 'K6',
      file,
      message: `Cesta ${file} obsahuje nepovolený znak.`,
    });

    it.each(['a￾.html', 'b￿.html', 'dir￿/x.html'])(
      'K6: znak mimo XML 1.0 v cestě %j',
      async (file) => {
        expect(await check({ ...validFiles, [file]: 'x' })).toEqual([invalidChar(file)]);
      },
    );

    it('K6: znak mimo XML 1.0 i v záznamu adresáře', async () => {
      expect(await check({ ...validFiles, 'd￾/': { dir: true } })).toEqual([invalidChar('d￾/')]);
    });

    it('K6: kódovaný surogát (ED A0 80) se přečte jako U+FFFD a projde', async () => {
      const zip = patchEntry(buildZip({ ...validFiles, 'čxxx.html': 'x' }), 'čxxx.html', {
        rename: Buffer.concat([Buffer.from([0xc4, 0x8d, 0xed, 0xa0, 0x80]), Buffer.from('.html')]),
      });
      expect(await check(zip)).toEqual([]);
    });

    it('K6: znaky mimo BMP (emoji) a U+FFFD projdou', async () => {
      expect(await check({ ...validFiles, '😀.html': 'x', '�.html': 'x' })).toEqual([]);
    });
  });

  describe('K5 a K4 jména, která jen připomínají zakázané vzory', () => {
    it('K5: .github/workflows/ci.yml není zakázaná složka ani soubor, jen K4 kvůli příponě', async () => {
      expect(await check({ ...validFiles, '.github/workflows/ci.yml': 'x' })).toEqual([
        k4('.github/workflows/ci.yml'),
      ]);
    });

    it('K5: anim.keyframes.css a x.pem.txt projdou', async () => {
      expect(
        await check({ ...validFiles, 'anim.keyframes.css': 'x', 'certs/x.pem.txt': 'x' }),
      ).toEqual([]);
    });
  });

  describe('Popisovače souborů', () => {
    it('kontrola nenechá otevřený soubor po žádném výsledku', async () => {
      const openFds = () => readdirSync('/proc/self/fd').length;
      const archives = await Promise.all(
        [
          buildZip(validFiles),
          RAR,
          withEntryCount(buildZip(validFiles), 0xffff),
          patchEntry(buildZip(validFiles), 'js/app.js', { localHeaderOffset: 0x7fffffff }),
          patchEntry(buildZip({ ...validFiles, 'a.html': INDEX }), 'a.html', { flags: 1 }),
          buildZip({ [`${'a'.repeat(5000)}.ts`]: 'x', [`${'b'.repeat(5000)}.ts`]: 'x' }),
          buildZip({ ...validFiles, [`${'a'.repeat(2000)}.html`]: 'x', '../x.html': 'x' }),
        ].map(writeTemp),
      );
      const before = openFds();
      for (let round = 0; round < 10; round++)
        for (const path of archives) await checker().check(path);
      // yauzl closes the descriptor asynchronously after close().
      const deadline = Date.now() + 2000;
      while (openFds() > before && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 20));
      expect(openFds()).toBeLessThanOrEqual(before);
    });
  });
});

function sortErrorsLikeChecker(errors: CheckError[]): CheckError[] {
  return [...errors].sort((a, b) => ((a.file ?? '') < (b.file ?? '') ? -1 : 1));
}
