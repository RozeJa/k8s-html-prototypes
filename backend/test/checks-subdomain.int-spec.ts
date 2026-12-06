import { HttpException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import type { CheckError } from '../src/checks/check-error';
import { SubdomainChecker } from '../src/checks/subdomain-checker';
import { loadConfig } from '../src/config/config';
import { PrismaClient } from '../src/generated/prisma/client';
import { testEnv, testPrisma } from './harness';

const S1_MESSAGE = 'Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.';
const S1_LENGTH = 'Subdoména musí mít 1 až 63 znaků.';
const S1_HYPHEN = 'Subdoména nesmí začínat ani končit pomlčkou.';
const s2 = (subdomain: string): CheckError => ({
  rule: 'S2',
  file: null,
  message: `Subdoména ${subdomain} je rezervovaná.`,
});
const S3_ERROR: CheckError = { rule: 'S3', file: null, message: 'Subdoména je obsazená.' };

function checker(env: Record<string, string> = {}): SubdomainChecker {
  return new SubdomainChecker(loadConfig({ ...testEnv, ...env }), testPrisma);
}

function createPrototype(subdomain: string, state: 'AKTIVNI' | 'SMAZANY' = 'AKTIVNI') {
  return testPrisma.prototype.create({
    data: {
      subdomain,
      state,
      createdBy: 'jnovak',
      deletedAt: state === 'SMAZANY' ? new Date() : null,
    },
  });
}

describe('S1 formát subdomény', () => {
  it('AK-03: Demo_Klient dá jen S1 s hláškou ze zadání', async () => {
    expect(await checker().check('Demo_Klient')).toEqual([
      { rule: 'S1', file: null, message: S1_MESSAGE },
    ]);
  });

  it.each(['', '-demo', 'demo-', 'a'.repeat(64), 'demo.klient', 'démo', 'demo klient', 'WWW'])(
    'S1: "%s" dá jednu chybu S1',
    async (subdomain) => {
      expect(await checker().check(subdomain)).toEqual([
        expect.objectContaining({ rule: 'S1', file: null }),
      ]);
    },
  );

  it.each([
    ['', S1_LENGTH],
    ['a'.repeat(64), S1_LENGTH],
    ['-demo', S1_HYPHEN],
    ['demo-', S1_HYPHEN],
    ['-', S1_HYPHEN],
    ['demo klient', S1_MESSAGE],
    ['demo-klient ', S1_MESSAGE],
    [' demo-klient', S1_MESSAGE],
    ['démo', S1_MESSAGE],
    ['WWW', S1_MESSAGE],
    ['-Demo', `${S1_MESSAGE} ${S1_HYPHEN}`],
    [`${'a'.repeat(63)}-`, `${S1_LENGTH} ${S1_HYPHEN}`],
    [`${'A'.repeat(64)}`, `${S1_MESSAGE} ${S1_LENGTH}`],
  ])(
    'Q01a postřeh 1: "%s" dá jednu chybu S1 s hláškou podle porušení: %s',
    async (subdomain, message) => {
      expect(await checker().check(subdomain)).toEqual([{ rule: 'S1', file: null, message }]);
    },
  );

  it.each(['a', 'a'.repeat(63), 'demo-klient', '123', 'x--y'])(
    'S1: "%s" projde',
    async (subdomain) => {
      expect(await checker().check(subdomain)).toEqual([]);
    },
  );
});

describe('S2 rezervovaná jména a adresa portálu', () => {
  it('AK-04: www dá jen S2', async () => {
    expect(await checker().check('www')).toEqual([s2('www')]);
  });

  it.each(['portal', 'api', 'admin', 'mail'])('S2: výchozí rezervované jméno %s', async (name) => {
    expect(await checker().check(name)).toEqual([s2(name)]);
  });

  it('AK-23: jméno přidané do RESERVED_SUBDOMAINS portál odmítne bez změny kódu', async () => {
    expect(await checker().check('test')).toEqual([]);
    expect(
      await checker({ RESERVED_SUBDOMAINS: 'www portal api admin mail test' }).check('test'),
    ).toEqual([s2('test')]);
  });

  it('S2: label adresy portálu z PORTAL_HOST je rezervovaný, i když není v seznamu', async () => {
    const env = { PORTAL_HOST: 'prototypy.proto.localhost', RESERVED_SUBDOMAINS: 'www' };
    expect(await checker(env).check('prototypy')).toEqual([s2('prototypy')]);
  });

  it('S2: portál mimo doménu prototypů žádné jméno neblokuje', async () => {
    const env = { PORTAL_HOST: 'portal.jinde.test', RESERVED_SUBDOMAINS: 'www' };
    expect(await checker(env).check('portal')).toEqual([]);
  });
});

describe('S3 obsazenost aktivním prototypem', () => {
  it('AK-05: subdoména aktivního prototypu demo-klient dá jen S3', async () => {
    const subdomainChecker = checker();
    await createPrototype('demo-klient');
    expect(await subdomainChecker.check('demo-klient')).toEqual([S3_ERROR]);
  });

  it('S3: subdoména smazaného prototypu je volná', async () => {
    await createPrototype('demo-klient', 'SMAZANY');
    expect(await checker().check('demo-klient')).toEqual([]);
  });

  it('S3: jiný aktivní prototyp subdoménu neblokuje', async () => {
    await createPrototype('demo-b');
    expect(await checker().check('demo-klient')).toEqual([]);
  });
});

describe('SVC-01 chyba: nedostupná databáze', () => {
  const unreachable = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: 'postgresql://prototypy:prototypy@127.0.0.1:1/prototypy_test',
    }),
  });

  afterAll(() => unreachable.$disconnect());

  it('kontrola S3 skončí výjimkou, kterou Nest převede na 503 s hláškou ze zadání', async () => {
    const subdomainChecker = new SubdomainChecker(loadConfig(testEnv), unreachable);
    const error: unknown = await subdomainChecker.check('demo-klient').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(503);
    expect((error as HttpException).getResponse()).toEqual({
      message: 'Kontrolu nelze dokončit, zkuste to znovu.',
    });
  });
});

describe('Oprava po review B03', () => {
  it('S2 a S3: rezervované jméno, které už aktivní prototyp používá, dá obě chyby', async () => {
    await createPrototype('www');
    expect(await checker().check('www')).toEqual([s2('www'), S3_ERROR]);
  });
});
