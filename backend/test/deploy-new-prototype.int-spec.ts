import { Readable } from 'node:stream';
import { ZipArchive } from '../src/checks/zip-archive';
import { loadConfig, type AppConfig } from '../src/config/config';
import { APP_CONFIG } from '../src/config/config.module';
import { buildZip, listKeys, testPrisma, type ZipContent } from './harness';
import { closedPort } from './harness/slack-stub';
import {
  allowStatements,
  checkErrors,
  deployResult,
  expectDirEmpty,
  expectSteps,
  FLOW,
  historyOf,
  hostOf,
  refuseStatement,
  snapshot,
  startDeployApp,
  startHttpStub,
  STEP,
  uploadNew,
  urlOf,
  userWithMailbox,
  UUID,
  watchDir,
  type DeployApp,
  type HttpStub,
} from './harness/deploy';
import { deleteMessagesTo, messagesTo, waitForMessage } from './harness/mailpit';
import { rawRequest, seedPrototype } from './harness/prototypes';
import { withComment, withDeclaredSize, withEntryCount } from './harness/zip-patch';
import { testEnv, type TestUser } from './harness';
import type TestAgent from 'supertest/lib/agent';

const INDEX = '<!doctype html><title>Demo klient</title><h1>Verze 1</h1>\n';
const APP_JS = 'console.log("Žluťoučký kůň");\r\nexport const x = 1;\n';
const DATA_JSON = '{ "jméno": "Kůň", "počet": 3 }\n';
const files: Record<string, string> = {
  'index.html': INDEX,
  'app.js': APP_JS,
  'data.json': DATA_JSON,
};
const archive = buildZip(files);
const bytes = (text: string) => Buffer.byteLength(text);

// RAR 5 signature followed by junk: what a renamed .rar looks like.
const RAR = Buffer.concat([
  Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]),
  Buffer.alloc(512, 7),
]);

const S1 = {
  rule: 'S1',
  file: null,
  message: 'Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.',
};
const S3 = { rule: 'S3', file: null, message: 'Subdoména je obsazená.' };
const K3 = {
  rule: 'K3',
  file: null,
  message: 'V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.',
};
const k4 = (file: string) => ({
  rule: 'K4',
  file,
  message: `Soubor ${file} má nepovolenou příponu. Nahrajte sestavený prototyp.`,
});

/** A sentence for the user, not a technical message (AK-24). */
function expectCzechSentence(text: string | null | undefined): void {
  expect(text?.trim()).toBeTruthy();
  expect(text).toMatch(/[áčďéěíňóřšťúůýž]/i);
  expect(text).not.toMatch(/Simulated|fault|Error\b|ECONN|undefined|\bnull\b|\bfailed\b/);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function expectNoEmail(to: string): Promise<void> {
  // The deploy waits for SMTP, Mailpit stores the message a moment later.
  await sleep(300);
  expect(await messagesTo(to)).toEqual([]);
}

describe('B07: POST /api/prototypes (UC-01, SVC-01, SVC-02, SVC-05 až SVC-09)', () => {
  let d: DeployApp;
  let k8s: HttpStub;
  let user: TestUser;
  let agent: TestAgent;

  beforeAll(async () => {
    // In a pod KUBERNETES_SERVICE_HOST points at the API server; NFR-02 says the portal never calls it.
    k8s = await startHttpStub();
    const { port } = new URL(k8s.url);
    d = await startDeployApp({
      KUBERNETES_SERVICE_HOST: '127.0.0.1',
      KUBERNETES_SERVICE_PORT: port,
    });
  });

  afterAll(async () => {
    await d.close();
    await k8s.close();
  });

  beforeEach(async () => {
    d.slack.requests.length = 0;
    d.slack.respondWith(200);
    user = userWithMailbox('b07');
    agent = await d.t.loginAs(user);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await allowStatements();
    await deleteMessagesTo(user.email);
    // The temp file is removed after every request, whatever the outcome.
    await expectDirEmpty(d.tmpDir);
  });

  describe('AK-01, FR-01: jen přihlášený uživatel a jen z portálu', () => {
    it('bez session vrátí 401 a nic se neuloží', async () => {
      const before = await snapshot();
      const res = await uploadNew(d.t.portal(), 'demo-klient', { archive });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'Nepřihlášen' });
      expect(await snapshot()).toEqual(before);
    });

    it('bez hlavičky X-Portal-Request vrátí 403 a nic se neuloží', async () => {
      const before = await snapshot();
      const res = await agent
        .post('/api/prototypes')
        .field('subdomain', 'demo-klient')
        .attach('archive', archive, 'archiv.zip');
      expect(res.status).toBe(403);
      expect(await snapshot()).toEqual(before);
    });
  });

  describe('UC-01 hlavní scénář', () => {
    it('AK-02: demo-klient s platným archivem: Nasazeno, subdoména vrací index.html, v historii NOVY_PROTOTYP, verze 1, USPECH', async () => {
      const res = await uploadNew(agent, 'demo-klient', { archive });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'USPECH',
        action: 'NOVY_PROTOTYP',
        prototypeId: expect.stringMatching(UUID) as unknown,
        subdomain: 'demo-klient',
        url: urlOf('demo-klient'),
        versionNumber: 1,
        currentVersionNumber: 1,
        error: null,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectSteps(result, FLOW.success);

      const served = await rawRequest(d.t.url, hostOf('demo-klient'), '/');
      expect(served.status).toBe(200);
      expect(served.text).toBe(INDEX);

      expect(await historyOf(result.prototypeId)).toEqual([
        expect.objectContaining({
          prototypeId: result.prototypeId,
          subdomain: 'demo-klient',
          user: 'jnovak',
          action: 'NOVY_PROTOTYP',
          versionNumber: 1,
          outcome: 'USPECH',
          error: null,
        }),
      ]);

      const list = await agent.get('/api/prototypes').expect(200);
      expect(list.body).toEqual([
        {
          id: result.prototypeId,
          subdomain: 'demo-klient',
          url: urlOf('demo-klient'),
          currentVersion: {
            number: 1,
            uploadedBy: 'jnovak',
            uploadedAt: expect.any(String) as unknown,
          },
        },
      ]);
    });

    it('SVC-02: prototyp AKTIVNI, posledni_cislo_verze 1, verze 1 je aktuální s cestou, velikostí, počtem souborů, autorem a popisem', async () => {
      const res = await uploadNew(agent, 'demo-klient', {
        archive,
        description: 'První verze pro klienta',
      });
      const { prototypeId } = deployResult(res);

      const prototype = await testPrisma.prototype.findUniqueOrThrow({
        where: { id: prototypeId },
        include: { versions: true },
      });
      expect(prototype).toMatchObject({
        subdomain: 'demo-klient',
        state: 'AKTIVNI',
        createdBy: 'jnovak',
        lastVersionNumber: 1,
        deletedAt: null,
      });
      expect(prototype.versions).toEqual([
        expect.objectContaining({
          id: prototype.currentVersionId,
          number: 1,
          storagePath: `${prototypeId}/v1/`,
          description: 'První verze pro klienta',
          sizeBytes: BigInt(bytes(INDEX) + bytes(APP_JS) + bytes(DATA_JSON)),
          fileCount: 3,
          uploadedBy: 'jnovak',
        }),
      ]);
    });

    it('AK-28, NFR-03: objekty jsou jen pod <id>/v1/, app.js a data.json se vrací beze změny s typem podle přípony', async () => {
      const { prototypeId } = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect((await listKeys()).sort()).toEqual([
        `${prototypeId}/v1/app.js`,
        `${prototypeId}/v1/data.json`,
        `${prototypeId}/v1/index.html`,
      ]);
      const js = await rawRequest(d.t.url, hostOf('demo-klient'), '/app.js');
      expect(js.status).toBe(200);
      expect(js.body.equals(Buffer.from(APP_JS))).toBe(true);
      expect(js.headers['content-type']).toMatch(/^text\/javascript/);
      const json = await rawRequest(d.t.url, hostOf('demo-klient'), '/data.json');
      expect(json.status).toBe(200);
      expect(json.body.equals(Buffer.from(DATA_JSON))).toBe(true);
      expect(json.headers['content-type']).toMatch(/^application\/json/);
    });

    it('SVC-02: složky se neukládají, cesty s ./, // a zpětným lomítkem se uloží pod normalizované klíče a obslouží', async () => {
      const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
      const content: Record<string, ZipContent> = {
        'index.html': INDEX,
        'css\\style.css': 'body { margin: 0 }',
        './docs//index.html': '<h1>Dokumentace</h1>',
        'img/': { dir: true },
        'img/logo.png': png,
        'stored.txt': { data: 'nekomprimovaný obsah', level: 0 },
      };
      const res = await uploadNew(agent, 'demo-klient', { archive: buildZip(content) });
      const { prototypeId } = deployResult(res);

      expect((await listKeys()).sort()).toEqual(
        ['css/style.css', 'docs/index.html', 'img/logo.png', 'index.html', 'stored.txt']
          .map((k) => `${prototypeId}/v1/${k}`)
          .sort(),
      );
      const version = await testPrisma.version.findFirstOrThrow({ where: { prototypeId } });
      expect(version.fileCount).toBe(5);
      const docs = await rawRequest(d.t.url, hostOf('demo-klient'), '/docs/');
      expect(docs.text).toBe('<h1>Dokumentace</h1>');
      const logo = await rawRequest(d.t.url, hostOf('demo-klient'), '/img/logo.png');
      expect(logo.body.equals(Buffer.from(png))).toBe(true);
      expect((await rawRequest(d.t.url, hostOf('demo-klient'), '/stored.txt')).text).toBe(
        'nekomprimovaný obsah',
      );
    });

    it('SVC-02: rozbaluje se jen to, co přečte kontrola: koncový záznam s menším počtem položek', async () => {
      // The end record lists 2 of 3 entries, the third is seen neither by the check nor by the upload.
      const zip = withEntryCount(buildZip({ 'index.html': INDEX, 'a.js': '1', 'b.js': '2' }), 2);
      const res = await uploadNew(agent, 'demo-klient', { archive: zip });

      expect(deployResult(res).outcome).toBe('USPECH');
      const { prototypeId } = deployResult(res);
      expect((await listKeys()).sort()).toEqual([
        `${prototypeId}/v1/a.js`,
        `${prototypeId}/v1/index.html`,
      ]);
      const version = await testPrisma.version.findFirstOrThrow({ where: { prototypeId } });
      expect(version.fileCount).toBe(2);
    });

    it('UC-01 krok 7, FR-18: do Slacku přijde jedna zpráva s odkazem, verzí, autorem a popisem, e-mail ne', async () => {
      await uploadNew(agent, 'demo-klient', { archive, description: 'Úprava formuláře' });

      expect(d.slack.texts()).toHaveLength(1);
      const [text] = d.slack.texts();
      expect(text).toContain(urlOf('demo-klient'));
      expect(text).toMatch(/verze\W*1\b/i);
      expect(text).toContain('Autor: Jan Novák (jnovak)');
      expect(text).toContain('Úprava formuláře');
      await expectNoEmail(user.email);
    });

    it('Q01a postřeh 3, SVC-09: autor bez jména jiného než login je ve Slacku jen login jako v historii', async () => {
      const plain = await d.t.loginAs(userWithMailbox('b07', 'jnovak', 'jnovak'));
      await uploadNew(plain, 'demo-klient', { archive });

      expect(d.slack.texts()).toHaveLength(1);
      const [text] = d.slack.texts();
      expect(text).toContain('Autor: jnovak\n');
      expect(text).not.toContain('(jnovak)');
    });

    it('AK-25, NFR-02: nasazení projde a portál nevolá Kubernetes API, ani když běží v podu', async () => {
      const res = await uploadNew(agent, 'demo-klient', { archive });

      expect(deployResult(res).outcome).toBe('USPECH');
      expect(k8s.requests).toEqual([]);
    });

    it('AK-30: popis s 500 znaky po převodu \\r\\n na \\n projde a uloží se s \\n', async () => {
      // A browser sends every line break of a textarea as \r\n in multipart.
      const lines = Array.from({ length: 10 }, (_, i) => `${i}`.padEnd(49, 'x'));
      const description = lines.join('\n');
      expect(description).toHaveLength(499);
      const sent = `${lines.join('\r\n')}y`;
      expect(sent.length).toBeGreaterThan(500);

      const res = await uploadNew(agent, 'demo-klient', { archive, description: sent });

      expect(res.status).toBe(200);
      const version = await testPrisma.version.findFirstOrThrow({
        where: { prototypeId: deployResult(res).prototypeId },
      });
      expect(version.description).toBe(`${description}y`);
      expect(version.description).toHaveLength(500);
    });

    it('bez popisu má verze popis null', async () => {
      const res = await uploadNew(agent, 'demo-klient', { archive });
      const version = await testPrisma.version.findFirstOrThrow({
        where: { prototypeId: deployResult(res).prototypeId },
      });
      expect(version.description).toBeNull();
    });

    it('dočasný soubor vznikne v TMP_DIR (archiv se nenačítá do paměti ani nerozbaluje na disk) a po odpovědi zmizí', async () => {
      const watcher = watchDir(d.tmpDir);
      try {
        const res = await uploadNew(agent, 'demo-klient', { archive });
        expect(deployResult(res).outcome).toBe('USPECH');
        await sleep(50);
      } finally {
        watcher.close();
      }
      // Exactly the uploaded archive, nothing extracted next to it.
      expect(watcher.created.size).toBe(1);
      await expectDirEmpty(d.tmpDir);
    });
  });

  describe('UC-01 4a: kontrola neprošla, 422 se všemi chybami a nic se neuloží (FR-07, FR-16)', () => {
    async function expectRejected(
      subdomain: string,
      zip: Buffer,
      errors: unknown[],
      total = errors.length,
    ): Promise<void> {
      const before = await snapshot();
      const res = await uploadNew(agent, subdomain, { archive: zip, description: 'Popis' });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ errors, total });
      // No prototype, version, object or history entry; no Slack message.
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
    }

    it('AK-03: subdoména Demo_Klient dá S1, nevznikne prototyp, objekt ani záznam v historii, e-mail se nepošle', async () => {
      await expectRejected('Demo_Klient', archive, [S1]);
      await expectNoEmail(user.email);
    });

    it('prázdná subdoména dá S1 s hláškou o délce (Q01a postřeh 1)', async () => {
      await expectRejected('', archive, [{ ...S1, message: 'Subdoména musí mít 1 až 63 znaků.' }]);
    });

    it('AK-04: subdoména www dá S2', async () => {
      await expectRejected('www', archive, [
        { rule: 'S2', file: null, message: 'Subdoména www je rezervovaná.' },
      ]);
    });

    it('AK-05: subdoména aktivního prototypu demo-klient dá S3', async () => {
      await seedPrototype({ subdomain: 'demo-klient', versions: [{ 'index.html': 'stará' }] });
      await expectRejected('demo-klient', archive, [S3]);
    });

    it('AK-06: archiv jen s projekt/index.html dá K3 s radou zabalit obsah složky', async () => {
      await expectRejected('demo-klient', buildZip({ 'projekt/index.html': INDEX }), [K3]);
    });

    it('AK-07: .env a node_modules/x.js dají najednou K4 .env, K5 .env a K5 node_modules/', async () => {
      await expectRejected(
        'demo-klient',
        buildZip({ ...files, '.env': 'SECRET=1', 'node_modules/x.js': 'x' }),
        [
          k4('.env'),
          { rule: 'K5', file: '.env', message: 'Archiv obsahuje zakázaný soubor .env.' },
          {
            rule: 'K5',
            file: 'node_modules/',
            message: 'Archiv obsahuje zakázanou složku node_modules/.',
          },
        ],
      );
    });

    it('AK-08: src/app.ts dá jen K4 se jménem souboru', async () => {
      await expectRejected('demo-klient', buildZip({ ...files, 'src/app.ts': 'x' }), [
        k4('src/app.ts'),
      ]);
    });

    it('AK-09 b: archiv s rozbaleným obsahem 1,5 GB dá K2', async () => {
      const zip = withDeclaredSize(
        buildZip({ ...files, 'big.txt': 'x' }),
        'big.txt',
        1.5 * 1024 ** 3,
      );
      await expectRejected('demo-klient', zip, [
        { rule: 'K2', file: null, message: 'Archiv nebo jeho rozbalený obsah je větší než 1 GB.' },
      ]);
    });

    it('AK-10: ../index.html dá jen K6 a v úložišti nevznikne žádný objekt', async () => {
      await expectRejected('demo-klient', buildZip({ ...files, '../index.html': INDEX }), [
        { rule: 'K6', file: '../index.html', message: 'Neplatná cesta ../index.html.' },
      ]);
      expect(await listKeys()).toEqual([]);
    });

    it('AK-29: RAR přejmenovaný na .zip a subdoména Demo_Klient dají najednou S1 a K1', async () => {
      await expectRejected('Demo_Klient', RAR, [
        S1,
        { rule: 'K1', file: null, message: 'Soubor není platný archiv ZIP.' },
      ]);
    });

    it('chyby subdomény jsou před chybami archivu (pořadí polí formuláře)', async () => {
      await expectRejected('www', buildZip({ 'projekt/index.html': INDEX }), [
        { rule: 'S2', file: null, message: 'Subdoména www je rezervovaná.' },
        K3,
      ]);
    });

    it('review B03 kolo 3 bod 1: 422 vrací nejvýš 100 chyb a souhrn, chyby subdomény se do stovky počítají', async () => {
      const many: Record<string, string> = { 'index.html': INDEX };
      for (let i = 0; i < 150; i++) many[`src/f${String(i).padStart(3, '0')}.ts`] = 'x';
      const shown = Array.from({ length: 99 }, (_, i) =>
        k4(`src/f${String(i).padStart(3, '0')}.ts`),
      );

      await expectRejected(
        'Demo_Klient',
        buildZip(many),
        [S1, ...shown, { rule: 'K4', file: null, message: '… a dalších 51 chyb.' }],
        151,
      );
    });

    it('oprava review B07 kolo 1 bod 1: 151 chyb archivu dá 101 položek a total 151 (souhrn se do total nepočítá)', async () => {
      const many: Record<string, string> = { 'index.html': INDEX };
      for (let i = 0; i < 151; i++) many[`src/f${String(i).padStart(3, '0')}.ts`] = 'x';
      const shown = Array.from({ length: 100 }, (_, i) =>
        k4(`src/f${String(i).padStart(3, '0')}.ts`),
      );

      await expectRejected(
        'demo-klient',
        buildZip(many),
        [...shown, { rule: 'K4', file: null, message: '… a dalších 51 chyb.' }],
        151,
      );
    });

    it.each([
      [101, 100, null],
      [102, 99, '… a další 2 chyby.'],
    ])(
      'oprava review B07 kolo 1 bod 1: S1 a K4, celkem %i chyb: S1, %i x K4, souhrn %s',
      async (total, shownK4, summary) => {
        const many: Record<string, string> = { 'index.html': INDEX };
        for (let i = 0; i < total - 1; i++) many[`src/f${String(i).padStart(3, '0')}.ts`] = 'x';
        const shown = Array.from({ length: shownK4 }, (_, i) =>
          k4(`src/f${String(i).padStart(3, '0')}.ts`),
        );
        const errors = summary
          ? [S1, ...shown, { rule: 'K4', file: null, message: summary }]
          : [S1, ...shown];

        await expectRejected('Demo_Klient', buildZip(many), errors, total);
      },
    );

    it('oprava review B07 kolo 1 bod 1: pod limitem je total rovno počtu chyb', async () => {
      const many: Record<string, string> = { 'index.html': INDEX };
      for (let i = 0; i < 99; i++) many[`src/f${String(i).padStart(3, '0')}.ts`] = 'x';
      const shown = Array.from({ length: 99 }, (_, i) =>
        k4(`src/f${String(i).padStart(3, '0')}.ts`),
      );

      await expectRejected('Demo_Klient', buildZip(many), [S1, ...shown], 100);
    });
  });

  describe('400: chyby mimo kontrolu archivu', () => {
    async function expectBadRequest(
      upload: Parameters<typeof uploadNew>[2],
      subdomain = 'demo-klient',
    ) {
      const before = await snapshot();
      const res = await uploadNew(agent, subdomain, upload);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: expect.any(String) as unknown });
      expectCzechSentence((res.body as { message: string }).message);
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
      return (res.body as { message: string }).message;
    }

    it('AK-30: popis s 501 znaky vrátí 400 a nic se neuloží', async () => {
      const message = await expectBadRequest({ archive, description: 'x'.repeat(501) });
      expect(message).toContain('500');
    });

    it('AK-30: víceřádkový popis s 501 znaky po převodu \\r\\n vrátí 400', async () => {
      const lines = Array.from({ length: 10 }, () => 'x'.repeat(49));
      // 10 x 49 + 9 line breaks + 2 = 501 after the conversion.
      await expectBadRequest({ archive, description: `${lines.join('\r\n')}zz` });
    });

    it('simulate s neznámou hodnotou vrátí 400', async () => {
      await expectBadRequest({ archive, simulate: 'VYPADEK' });
    });

    it('simulate CHYBA_MAZANI u nahrání nemá smysl a vrátí 400', async () => {
      await expectBadRequest({ archive, simulate: 'CHYBA_MAZANI' });
    });

    it('chybějící archiv vrátí 400', async () => {
      await expectBadRequest({ description: 'bez souboru' });
    });
  });

  describe('UC-01 5a, 6a: nasazení se nepovedlo (FR-14, FR-15, FR-16, SVC-06, SVC-07)', () => {
    it('AK-13: test dostupnosti demo-novy selže: NEUSPECH, prototyp není v seznamu, v historii NOVY_PROTOTYP NEUSPECH, e-mail, do Slacku nic', async () => {
      const other = await seedPrototype({
        subdomain: 'demo-jiny',
        versions: [{ 'index.html': 'jiný' }],
      });
      const otherKeys = await listKeys(`${other.id}/`);

      const res = await uploadNew(agent, 'demo-novy', { archive, simulate: 'NEDOSTUPNOST' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toEqual({
        outcome: 'NEUSPECH',
        action: 'NOVY_PROTOTYP',
        prototypeId: expect.stringMatching(UUID) as unknown,
        subdomain: 'demo-novy',
        url: null,
        versionNumber: 1,
        currentVersionNumber: null,
        error: expect.stringMatching(/HTTP 500/) as unknown,
        warnings: [],
        steps: expect.any(Array) as unknown,
      });
      expectSteps(result, FLOW.unavailable);
      expectCzechSentence(result.error);

      // SVC-06 for a new prototype: version 1 and its files are gone, the prototype is SMAZANY.
      const prototype = await testPrisma.prototype.findUniqueOrThrow({
        where: { id: result.prototypeId },
      });
      expect(prototype).toMatchObject({
        state: 'SMAZANY',
        currentVersionId: null,
        lastVersionNumber: 1,
      });
      expect(prototype.deletedAt).toBeInstanceOf(Date);
      expect(await testPrisma.version.count({ where: { prototypeId: result.prototypeId } })).toBe(
        0,
      );
      expect(await listKeys(`${result.prototypeId}/`)).toEqual([]);
      // Only what this deploy wrote is deleted.
      expect(await listKeys(`${other.id}/`)).toEqual(otherKeys);

      const list = await agent.get('/api/prototypes').expect(200);
      expect((list.body as { subdomain: string }[]).map((p) => p.subdomain)).toEqual(['demo-jiny']);
      await agent.get(`/api/prototypes/${result.prototypeId}`).expect(404);
      expect((await rawRequest(d.t.url, hostOf('demo-novy'), '/')).status).toBe(404);

      const [entry] = await historyOf(result.prototypeId);
      expect(await historyOf(result.prototypeId)).toHaveLength(1);
      expect(entry).toMatchObject({
        subdomain: 'demo-novy',
        user: 'jnovak',
        action: 'NOVY_PROTOTYP',
        versionNumber: 1,
        outcome: 'NEUSPECH',
      });
      expect(entry.error).toMatch(/HTTP 500/);

      const mail = await waitForMessage(user.email);
      expect(mail.Subject).toContain('demo-novy');
      expect(mail.Text).toContain('Nový prototyp');
      expect(mail.Text).toContain(entry.error!);
      // Q01a postřeh 2: no link to a prototype that was not created, the e-mail says so.
      expect(mail.Text).not.toContain(urlOf('demo-novy'));
      expect(mail.Text).not.toMatch(/https?:\/\//);
      expect(mail.Text).toMatch(/prototyp nevznikl/i);
      expect(d.slack.requests).toEqual([]);
    });

    it('AK-13: subdoménu demo-novy lze hned použít znovu', async () => {
      const failed = deployResult(
        await uploadNew(agent, 'demo-novy', { archive, simulate: 'NEDOSTUPNOST' }),
      );
      expect(failed.outcome).toBe('NEUSPECH');

      const res = await uploadNew(agent, 'demo-novy', { archive });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result.outcome).toBe('USPECH');
      expect(result.prototypeId).not.toBe(failed.prototypeId);
      expect(result.versionNumber).toBe(1);
      expect((await rawRequest(d.t.url, hostOf('demo-novy'), '/')).text).toBe(INDEX);
      expect(
        (await testPrisma.historyEntry.findMany({ orderBy: { time: 'asc' } })).map((e) => [
          e.prototypeId,
          e.outcome,
        ]),
      ).toEqual([
        [failed.prototypeId, 'NEUSPECH'],
        [result.prototypeId, 'USPECH'],
      ]);
    });

    it('SVC-02 chyba zápisu (CHYBA_ZAPISU): SVC-05 se nevolá, prototyp se odstraní, v historii NEUSPECH s popisem chyby zápisu, e-mail', async () => {
      const res = await uploadNew(agent, 'demo-novy', { archive, simulate: 'CHYBA_ZAPISU' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        action: 'NOVY_PROTOTYP',
        subdomain: 'demo-novy',
        url: null,
        versionNumber: 1,
        currentVersionNumber: null,
        warnings: [],
      });
      expectSteps(result, FLOW.writeFailed);
      expectCzechSentence(result.error);

      const prototype = await testPrisma.prototype.findUniqueOrThrow({
        where: { id: result.prototypeId },
      });
      expect(prototype.state).toBe('SMAZANY');
      expect(await testPrisma.version.count()).toBe(0);
      expect(await listKeys()).toEqual([]);

      const [entry] = await historyOf(result.prototypeId);
      expect(entry).toMatchObject({
        action: 'NOVY_PROTOTYP',
        versionNumber: 1,
        outcome: 'NEUSPECH',
      });
      expect(entry.error).toMatch(/úložiště|uložit|zápis/i);
      expect((await waitForMessage(user.email)).Text).toContain(entry.error!);
      expect(d.slack.requests).toEqual([]);
    });

    it('SVC-02: rozbalený obsah neodpovídá deklarované velikosti: selhání uložení, rozepsané objekty se smažou', async () => {
      // The check trusts the declared 10 B, extraction finds 100 kB of data.
      const zip = withDeclaredSize(
        buildZip({ 'index.html': INDEX, 'big.js': 'x'.repeat(100_000) }),
        'big.js',
        10,
      );

      const res = await uploadNew(agent, 'demo-novy', { archive: zip });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, FLOW.writeFailed);
      expect(await listKeys()).toEqual([]);
      expect(
        (await testPrisma.prototype.findUniqueOrThrow({ where: { id: result.prototypeId } })).state,
      ).toBe('SMAZANY');
      expect((await historyOf(result.prototypeId))[0]).toMatchObject({ outcome: 'NEUSPECH' });
      await waitForMessage(user.email);
      // Review B07 kolo 1 bod 3: the archive is at fault, not the storage.
      const save = result.steps.find((s) => s.name === STEP.save)!;
      expect(save.detail).toContain('big.js');
      expect(save.detail).not.toMatch(/úložiště|databáz/);
      expect(result.error).toContain(save.detail);
    });

    it('oprava review B07 kolo 1 bod 5: nastavení SMAZANY selže: prototyp dál obsluhuje verzi 1, odpověď má aktuální 1 a adresu', async () => {
      await refuseStatement('b07_fail_deleted', 'Prototype', 'UPDATE', `NEW.state = 'SMAZANY'`);

      const res = await uploadNew(agent, 'demo-novy', { archive, simulate: 'NEDOSTUPNOST' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result).toMatchObject({
        outcome: 'NEUSPECH',
        versionNumber: 1,
        currentVersionNumber: 1,
        url: urlOf('demo-novy'),
      });
      expect(result.error).toMatch(/obnov/i);
      const prototype = await testPrisma.prototype.findUniqueOrThrow({
        where: { id: result.prototypeId },
        include: { currentVersion: true },
      });
      expect(prototype.state).toBe('AKTIVNI');
      expect(prototype.currentVersion?.number).toBe(1);
      expect((await rawRequest(d.t.url, hostOf('demo-novy'), '/')).text).toBe(INDEX);
      expect((await historyOf(result.prototypeId))[0]).toMatchObject({
        outcome: 'NEUSPECH',
        error: result.error,
      });
      await waitForMessage(user.email);
    });
  });

  describe('SVC-05: test dostupnosti přes AVAILABILITY_CHECK_BASE_URL', () => {
    let gateway: HttpStub;
    let config: AppConfig;

    beforeAll(async () => {
      // Stands in for the public address (Gateway) the check goes through in production.
      gateway = await startHttpStub();
    });

    afterAll(() => gateway.close());

    beforeEach(() => {
      gateway.requests.length = 0;
      config = d.t.app.get<AppConfig>(APP_CONFIG);
      config.availabilityCheckBaseUrl = gateway.url;
    });

    afterEach(() => {
      config.availabilityCheckBaseUrl = d.t.url;
      config.availabilityTimeoutMs = 10_000;
    });

    it('pošle GET / s hlavičkou Host <subdoména>.<doména> a projde při 200 a těle shodném s index.html', async () => {
      gateway.respondWith({ status: 200, body: INDEX });

      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('USPECH');
      expect(gateway.requests).toEqual([expect.objectContaining({ method: 'GET', path: '/' })]);
      expect(gateway.requests[0].headers.host).toBe(hostOf('demo-klient'));
    });

    it('200 s jiným tělem, než má index.html nové verze, je nedostupný', async () => {
      gateway.respondWith({ status: 200, body: '<h1>Stará verze z cache</h1>' });

      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, FLOW.unavailable);
      expectCzechSentence(result.error);
    });

    it('jiný stav než 200 je nedostupný', async () => {
      gateway.respondWith({ status: 404, body: INDEX });

      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('NEUSPECH');
      expect(result.error).toMatch(/HTTP 404/);
    });

    it('odpověď, která nepřijde do AVAILABILITY_TIMEOUT_MS, je nedostupný', async () => {
      gateway.respondWith('hang');
      config.availabilityTimeoutMs = 300;

      const started = Date.now();
      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, FLOW.unavailable);
      expect(Date.now() - started).toBeLessThan(5000);
    });

    it('chyba spojení je nedostupný', async () => {
      config.availabilityCheckBaseUrl = `http://127.0.0.1:${await closedPort()}`;

      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, FLOW.unavailable);
      expectCzechSentence(result.error);
    });
  });

  describe('SVC-08, SVC-09: selhání historie a Slacku změnu nevrací', () => {
    afterEach(async () => {
      await testPrisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS b07_fail_history ON "HistoryEntry"',
      );
      await testPrisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS b07_fail_history()');
    });

    it('AK-17 (nový prototyp): Slack odpoví 500, změna přesto skončí USPECH a krok Slacku je CHYBA', async () => {
      d.slack.respondWith(500);

      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('USPECH');
      expectSteps(result, [...FLOW.success.slice(0, -1), [STEP.slack, 'CHYBA']]);
      expect(d.slack.requests).toHaveLength(1);
      expect((await historyOf(result.prototypeId))[0].outcome).toBe('USPECH');
      expect((await rawRequest(d.t.url, hostOf('demo-klient'), '/')).text).toBe(INDEX);
    });

    it('Slack neodpovídá: nasazení skončí po NOTIFICATION_TIMEOUT_MS jako USPECH', async () => {
      d.slack.respondWith('hang');

      const started = Date.now();
      const result = deployResult(await uploadNew(agent, 'demo-klient', { archive }));

      expect(result.outcome).toBe('USPECH');
      expect(result.steps.at(-1)).toMatchObject({ name: STEP.slack, status: 'CHYBA' });
      expect(Date.now() - started).toBeLessThan(5000);
    });

    it('SVC-08: zápis do historie selže, změna zůstane, uživatel vidí varování a Slack se pošle i tak', async () => {
      // A real database refusing the insert, as when the history table is unavailable.
      await testPrisma.$executeRawUnsafe(`CREATE FUNCTION b07_fail_history() RETURNS trigger
        LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'b07: historie nedostupná'; END $$`);
      await testPrisma.$executeRawUnsafe(`CREATE TRIGGER b07_fail_history BEFORE INSERT ON "HistoryEntry"
        FOR EACH ROW EXECUTE FUNCTION b07_fail_history()`);

      const res = await uploadNew(agent, 'demo-klient', { archive, description: 'Popis' });

      expect(res.status).toBe(200);
      const result = deployResult(res);
      expect(result.outcome).toBe('USPECH');
      expect(result.warnings).toEqual(['Záznam v historii se nepodařilo zapsat.']);
      expectSteps(result, [
        [STEP.check, 'OK'],
        [STEP.save, 'OK'],
        [STEP.test, 'OK'],
        [STEP.history, 'CHYBA'],
        [STEP.slack, 'OK'],
      ]);
      expect(await testPrisma.historyEntry.count()).toBe(0);
      expect(d.slack.texts()).toHaveLength(1);
      expect((await rawRequest(d.t.url, hostOf('demo-klient'), '/')).text).toBe(INDEX);
    });
  });

  describe('souběh dvou nasazení stejné subdomény (S3 přes unikátní index)', () => {
    it.each(['demo-soubeh-1', 'demo-soubeh-2', 'demo-soubeh-3'])(
      '%s: jedno nasazení projde, druhé skončí 422 s chybou S3, aktivní je jeden prototyp',
      async (subdomain) => {
        const other = await d.t.loginAs(
          userWithMailbox('b07-soubeh', 'pdvorak', 'Petra Dvořáková'),
        );

        const responses = await Promise.all([
          uploadNew(agent, subdomain, { archive }),
          uploadNew(other, subdomain, { archive: buildZip({ ...files, 'x.js': 'druhý' }) }),
        ]);

        expect(responses.map((r) => r.status).sort()).toEqual([200, 422]);
        const winner = responses.find((r) => r.status === 200)!;
        const loser = responses.find((r) => r.status === 422)!;
        expect(loser.body).toEqual({ errors: [S3], total: 1 });
        const result = deployResult(winner);
        expect(result.outcome).toBe('USPECH');

        expect(await testPrisma.prototype.findMany({ where: { subdomain } })).toEqual([
          expect.objectContaining({ id: result.prototypeId, state: 'AKTIVNI' }),
        ]);
        expect(await testPrisma.historyEntry.findMany()).toEqual([
          expect.objectContaining({ prototypeId: result.prototypeId, outcome: 'USPECH' }),
        ]);
        expect((await listKeys()).every((k) => k.startsWith(`${result.prototypeId}/v1/`))).toBe(
          true,
        );
        expect(d.slack.requests).toHaveLength(1);
      },
    );
  });
});

describe('B07: konfigurace nasazení', () => {
  afterEach(() => jest.restoreAllMocks());

  it('simulate bez DEMO_FAULTS=true vrátí 400 u obou nahrání a nic se neuloží', async () => {
    const d = await startDeployApp({ DEMO_FAULTS: 'false' });
    try {
      const agent = await d.t.loginAs('jnovak');
      const { id } = await seedPrototype({
        subdomain: 'demo-klient',
        versions: [{ 'index.html': 'v1' }],
      });
      const before = await snapshot();

      const created = await uploadNew(agent, 'demo-novy', { archive, simulate: 'NEDOSTUPNOST' });
      const version = await agent
        .post(`/api/prototypes/${id}/versions`)
        .set('X-Portal-Request', '1')
        .field('simulate', 'CHYBA_ZAPISU')
        .attach('archive', archive, 'archiv.zip');

      for (const res of [created, version]) {
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ message: expect.any(String) as unknown });
      }
      expect(await snapshot()).toEqual(before);
      expect(d.slack.requests).toEqual([]);
      await expectDirEmpty(d.tmpDir);
    } finally {
      await d.close();
    }
  });

  it('503: databáze nedostupná během kontroly, nic se neuloží a dočasný soubor zmizí', async () => {
    const port = await closedPort();
    const d = await startDeployApp({
      DATABASE_URL: `postgresql://prototypy:prototypy@127.0.0.1:${port}/prototypy`,
    });
    try {
      const agent = await d.t.loginAs('jnovak');
      const created = await uploadNew(agent, 'demo-klient', { archive });
      const version = await agent
        .post('/api/prototypes/00000000-0000-4000-8000-000000000000/versions')
        .set('X-Portal-Request', '1')
        .attach('archive', archive, 'archiv.zip');

      for (const res of [created, version]) {
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ message: 'Kontrolu nelze dokončit, zkuste to znovu.' });
      }
      expect(await listKeys()).toEqual([]);
      expect(d.slack.requests).toEqual([]);
      await expectDirEmpty(d.tmpDir);
    } finally {
      await d.close();
    }
  });

  describe('oprava review B07 kolo 1 bod 4: časový limit požadavku HTTP serveru (nahrání 1 GB)', () => {
    it('výchozí UPLOAD_REQUEST_TIMEOUT_MS je hodina, ne 300 s z Node', async () => {
      expect(loadConfig(testEnv).uploadRequestTimeoutMs).toBe(3_600_000);
      const d = await startDeployApp();
      try {
        expect(d.t.app.getHttpServer().requestTimeout).toBe(3_600_000);
      } finally {
        await d.close();
      }
    });

    it('server použije hodnotu UPLOAD_REQUEST_TIMEOUT_MS', async () => {
      const d = await startDeployApp({ UPLOAD_REQUEST_TIMEOUT_MS: '1234567' });
      try {
        expect(d.t.app.getHttpServer().requestTimeout).toBe(1_234_567);
      } finally {
        await d.close();
      }
    });

    it('neplatná hodnota se pojmenuje', () => {
      expect(() => loadConfig({ ...testEnv, UPLOAD_REQUEST_TIMEOUT_MS: '1h' })).toThrow(
        /UPLOAD_REQUEST_TIMEOUT_MS/,
      );
    });
  });

  describe('oprava review B07 kolo 1 bod 6: měřič skutečně rozbalených bajtů', () => {
    const limit = 4096;
    let d: DeployApp;
    let agent: TestAgent;
    const filler = (n: number) => 'x'.repeat(n);

    beforeAll(async () => {
      d = await startDeployApp({ MAX_ARCHIVE_BYTES: String(limit) });
    });

    afterAll(() => d.close());

    beforeEach(async () => {
      agent = await d.t.loginAs('jnovak');
    });

    afterEach(() => jest.restoreAllMocks());

    it('rozbalený obsah přesně na limitu projde (archiv je díky kompresi menší)', async () => {
      const zip = buildZip({ 'index.html': INDEX, 'big.js': filler(limit - bytes(INDEX)) });
      expect(zip.length).toBeLessThan(limit);

      const res = await uploadNew(agent, 'demo-klient', { archive: zip });

      expect(deployResult(res).outcome).toBe('USPECH');
    });

    it('rozbalí-li se víc, než položky deklarují, uložení skončí chybou K2 a nic nezůstane', async () => {
      // yauzl itself refuses more bytes than declared; this stands for a decoder that does not.
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the archive as `this`
      const open = ZipArchive.prototype.openReadStream;
      jest.spyOn(ZipArchive.prototype, 'openReadStream').mockImplementation(function (
        this: ZipArchive,
        entry,
      ) {
        return entry.key === 'big.js'
          ? Promise.resolve(Readable.from([Buffer.from(filler(limit))]))
          : open.call(this, entry);
      });

      const res = await uploadNew(agent, 'demo-klient', {
        archive: buildZip({ 'index.html': INDEX, 'big.js': filler(10) }),
      });

      const result = deployResult(res);
      expect(result.outcome).toBe('NEUSPECH');
      expectSteps(result, FLOW.writeFailed);
      const save = result.steps.find((s) => s.name === STEP.save)!;
      expect(save.detail).toBe('Archiv nebo jeho rozbalený obsah je větší než 4 kB.');
      expect(result.error).toContain(save.detail);
      expect(await listKeys()).toEqual([]);
      expect(await testPrisma.version.count()).toBe(0);
    });
  });

  describe('AK-09 a: archiv nad MAX_ARCHIVE_BYTES (multer s limitem MAX_ARCHIVE_BYTES + 1)', () => {
    const limit = archive.length;
    let d: DeployApp;
    let agent: TestAgent;

    beforeAll(async () => {
      d = await startDeployApp({ MAX_ARCHIVE_BYTES: String(limit) });
    });

    afterAll(() => d.close());

    beforeEach(async () => {
      agent = await d.t.loginAs('jnovak');
    });

    it('archiv přesně na limitu projde', async () => {
      const res = await uploadNew(agent, 'demo-klient', { archive });
      expect(res.status).toBe(200);
      expect(deployResult(res).outcome).toBe('USPECH');
    });

    it('archiv o bajt větší dá jen K2 a nic se neuloží', async () => {
      const res = await uploadNew(agent, 'demo-klient', { archive: withComment(archive, 'x') });
      expect(res.status).toBe(422);
      expect(checkErrors(res)).toEqual([
        {
          rule: 'K2',
          file: null,
          message: expect.stringMatching(
            /^Archiv nebo jeho rozbalený obsah je větší než /,
          ) as unknown,
        },
      ]);
      expect(await listKeys()).toEqual([]);
      await expectDirEmpty(d.tmpDir);
    });

    it('mnohem větší archiv se nepřijme celý: K2 spolu s chybou subdomény, dočasný soubor zmizí', async () => {
      const big = buildZip({
        ...files,
        'big.bin': { data: 'x'.repeat(8 * 1024 * 1024), level: 0 },
      });
      const res = await uploadNew(agent, 'Demo_Klient', { archive: big });
      expect(res.status).toBe(422);
      expect(checkErrors(res).map((e) => e.rule)).toEqual(['S1', 'K2']);
      expect(await testPrisma.prototype.count()).toBe(0);
      await expectDirEmpty(d.tmpDir);
    });
  });
});
