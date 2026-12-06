import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/config/config';
import { startApp } from './harness';

const required = {
  PROTOTYPE_DOMAIN: 'proto.example.com',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  S3_ENDPOINT: 'http://localhost:3900',
  S3_BUCKET: 'prototypes',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  OIDC_ISSUER: 'http://localhost:8080/realms/prototypy',
  OIDC_CLIENT_ID: 'portal',
  OIDC_CLIENT_SECRET: 'client-secret',
  SESSION_SECRET: 'session-secret-of-at-least-32-characters',
};

const defaultExtensions =
  'html htm css js mjs json map txt xml webmanifest png jpg jpeg gif svg webp avif ico woff woff2 ttf otf mp4 webm mp3 pdf'.split(
    ' ',
  );

describe('Konfigurace: výchozí hodnoty podle T5 kap. 5', () => {
  it('bez nepovinných proměnných platí výchozí hodnoty', () => {
    const config = loadConfig(required);

    expect(config.reservedSubdomains).toEqual(['www', 'portal', 'api', 'admin', 'mail']);
    expect(config.allowedExtensions).toEqual(defaultExtensions);
    expect(config.maxArchiveBytes).toBe(1024 ** 3);
    expect(config.portalHost).toBe('portal.proto.example.com');
    expect(config.s3.region).toBe('garage');
    expect(config.smtp.host).toBeNull();
    expect(config.slackWebhookUrl).toBeNull();
    expect(config.availabilityCheckBaseUrl).toBeNull();
    expect(config.demoFaults).toBe(false);
    expect(config.authDevLogin).toBe(false);
  });

  it('prázdná hodnota (jako v .env.example) znamená výchozí hodnotu', () => {
    const config = loadConfig({
      ...required,
      PORTAL_HOST: '',
      RESERVED_SUBDOMAINS: '',
      MAX_ARCHIVE_BYTES: '',
      SMTP_HOST: '',
      SLACK_WEBHOOK_URL: '',
    });

    expect(config.portalHost).toBe('portal.proto.example.com');
    expect(config.reservedSubdomains).toEqual(['www', 'portal', 'api', 'admin', 'mail']);
    expect(config.maxArchiveBytes).toBe(1024 ** 3);
    expect(config.smtp.host).toBeNull();
    expect(config.slackWebhookUrl).toBeNull();
  });

  it('nastavené hodnoty mají přednost před výchozími', () => {
    const config = loadConfig({
      ...required,
      PORTAL_HOST: 'prototypy.example.com',
      MAX_ARCHIVE_BYTES: '1000',
      SLACK_WEBHOOK_URL: 'https://hooks.slack.com/services/x',
      DEMO_FAULTS: 'true',
    });

    expect(config.prototypeDomain).toBe('proto.example.com');
    expect(config.portalHost).toBe('prototypy.example.com');
    expect(config.maxArchiveBytes).toBe(1000);
    expect(config.slackWebhookUrl).toBe('https://hooks.slack.com/services/x');
    expect(config.demoFaults).toBe(true);
    expect(config.databaseUrl).toBe(required.DATABASE_URL);
  });
});

describe('Konfigurace: seznamy oddělené mezerou', () => {
  it('rozdělí seznam podle mezer a ignoruje nadbytečné mezery', () => {
    const config = loadConfig({
      ...required,
      RESERVED_SUBDOMAINS: '  www   portal\tapi  ',
      ALLOWED_EXTENSIONS: 'html css  png',
    });

    expect(config.reservedSubdomains).toEqual(['www', 'portal', 'api']);
    expect(config.allowedExtensions).toEqual(['html', 'css', 'png']);
  });
});

describe('Konfigurace: seznamy bez ohledu na velikost písmen (K4, NFR-07)', () => {
  it('rezervovaná jména a přípony převede na malá písmena', () => {
    const config = loadConfig({
      ...required,
      RESERVED_SUBDOMAINS: 'WWW Portal',
      ALLOWED_EXTENSIONS: 'HTML Css',
    });

    expect(config.reservedSubdomains).toEqual(['www', 'portal']);
    expect(config.allowedExtensions).toEqual(['html', 'css']);
  });

  it('u přípon odstraní úvodní tečku', () => {
    const config = loadConfig({ ...required, ALLOWED_EXTENSIONS: '.html .CSS png .' });

    expect(config.allowedExtensions).toEqual(['html', 'css', 'png']);
  });
});

describe('Konfigurace: validace při startu', () => {
  it('B01-AK3: bez DATABASE_URL chyba pojmenuje chybějící proměnnou', () => {
    const { DATABASE_URL: _omit, ...env } = required;

    expect(() => loadConfig(env)).toThrow(/DATABASE_URL/);
  });

  it('chybějící povinná proměnná je chyba i při prázdné hodnotě', () => {
    expect(() => loadConfig({ ...required, PROTOTYPE_DOMAIN: '' })).toThrow(/PROTOTYPE_DOMAIN/);
  });

  it('neplatné číslo v MAX_ARCHIVE_BYTES je chyba, která proměnnou pojmenuje', () => {
    expect(() => loadConfig({ ...required, MAX_ARCHIVE_BYTES: '1GB' })).toThrow(
      /MAX_ARCHIVE_BYTES/,
    );
  });
});

describe('Start aplikace', () => {
  it('B01-AK3: bez DATABASE_URL aplikace nenastartuje a řekne proč', async () => {
    const { DATABASE_URL: _omit, ...env } = process.env;

    const { exitCode, output } = await startApp(env);

    expect(output).not.toContain('successfully started');
    expect(output).toContain('DATABASE_URL');
    expect(exitCode).not.toBe(0);
    expect(exitCode).not.toBeNull();
  });

  // Control for the test above: the failure must come from the missing variable, not from the setup.
  it('s úplnou konfigurací aplikace nastartuje', async () => {
    const { output } = await startApp(process.env);

    expect(output).toContain('successfully started');
  });

  it('B02a: FRONTEND_DIST_DIR bez index.html: aplikace nenastartuje a řekne proč', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'portal-fe-empty-'));
    try {
      const { exitCode, output } = await startApp({ ...process.env, FRONTEND_DIST_DIR: dir });

      expect(output).not.toContain('successfully started');
      expect(output).toContain('FRONTEND_DIST_DIR');
      expect(exitCode).not.toBe(0);
      expect(exitCode).not.toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Konfigurace: MAX_ARCHIVE_ENTRIES (oprava B03 po review)', () => {
  it('výchozí limit je 20 000 položek, nastavená hodnota má přednost, neplatná se pojmenuje', () => {
    expect(loadConfig(required).maxArchiveEntries).toBe(20_000);
    expect(loadConfig({ ...required, MAX_ARCHIVE_ENTRIES: '' }).maxArchiveEntries).toBe(20_000);
    expect(loadConfig({ ...required, MAX_ARCHIVE_ENTRIES: '500' }).maxArchiveEntries).toBe(500);
    expect(() => loadConfig({ ...required, MAX_ARCHIVE_ENTRIES: '20k' })).toThrow(
      /MAX_ARCHIVE_ENTRIES/,
    );
  });
});

describe('Konfigurace: NOTIFICATION_TIMEOUT_MS (oprava B06 po review)', () => {
  it('výchozí timeout notifikací je 5 s, nula se odmítne a proměnná se pojmenuje', () => {
    expect(loadConfig(required).notificationTimeoutMs).toBe(5000);
    expect(loadConfig({ ...required, NOTIFICATION_TIMEOUT_MS: '300' }).notificationTimeoutMs).toBe(
      300,
    );
    expect(() => loadConfig({ ...required, NOTIFICATION_TIMEOUT_MS: '0' })).toThrow(
      /NOTIFICATION_TIMEOUT_MS/,
    );
  });
});
