import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import { loadConfig } from '../src/config/config';
import { ConfigModule } from '../src/config/config.module';
import { EmailNotifier, type FailureEmail } from '../src/notifications/email-notifier';
import { NotificationsModule } from '../src/notifications/notifications.module';
import { SlackNotifier } from '../src/notifications/slack-notifier';
import { testEnv } from './harness';
import { captureLogs, type CapturedLogs } from './harness/logs';
import { expectFailed } from './harness/notifications';
import { deleteMessagesTo, messagesTo, uniqueRecipient, waitForMessage } from './harness/mailpit';
import { closedPort } from './harness/slack-stub';
import { startSmtpStub, trustTestCertificate, type SmtpStub } from './harness/smtp-stub';

const ACTION_LABELS = {
  NOVY_PROTOTYP: 'Nový prototyp',
  NOVA_VERZE: 'Nová verze',
  NAVRAT_VERZE: 'Návrat na verzi',
} as const;

const version = (n: number) => new RegExp(`verze\\W*${n}\\b`, 'i');
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function notifier(env: Record<string, string> = {}): EmailNotifier {
  return new EmailNotifier(loadConfig({ ...testEnv, ...env }));
}

function failure(overrides: Partial<FailureEmail> = {}): FailureEmail {
  const subdomain = overrides.subdomain ?? `b06-${randomBytes(3).toString('hex')}`;
  return {
    to: uniqueRecipient('b06-email'),
    subdomain,
    action: 'NOVA_VERZE',
    versionNumber: 3,
    error: 'Prototyp na subdoméně nevrací 200 (HTTP 500).',
    url: `https://${subdomain}.proto.localhost/`,
    ...overrides,
  };
}

describe('B06: EmailNotifier (SVC-07, FR-15)', () => {
  let logs: CapturedLogs;
  const recipients: string[] = [];
  let stub: SmtpStub | null = null;

  beforeEach(() => {
    logs = captureLogs();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await stub?.close();
    stub = null;
    await Promise.all(recipients.splice(0).map(deleteMessagesTo));
  });

  const sent = (email: FailureEmail) => {
    recipients.push(email.to);
    return email;
  };

  it('B06: NotificationsModule poskytuje EmailNotifier a SlackNotifier pro B07 až B09', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, NotificationsModule],
    }).compile();
    try {
      expect(moduleRef.get(EmailNotifier)).toBeInstanceOf(EmailNotifier);
      expect(moduleRef.get(SlackNotifier)).toBeInstanceOf(SlackNotifier);
    } finally {
      await moduleRef.close();
    }
  });

  describe('B06-AK1: e-mail dorazí do Mailpitu', () => {
    it.each(Object.entries(ACTION_LABELS))(
      'B06-AK1, FR-15: %s: subdoména, akce česky, verze, popis chyby a odkaz',
      async (action, label) => {
        const email = sent(failure({ action: action as FailureEmail['action'], versionNumber: 4 }));

        await expect(notifier().sendFailure(email)).resolves.toEqual({ status: 'SENT' });

        const message = await waitForMessage(email.to);
        expect(message.To.map((a) => a.Address)).toEqual([email.to]);
        expect(message.From.Address).toBe(testEnv.SMTP_FROM);
        expect(message.Subject).toContain(email.subdomain);
        expect(message.Text).toContain(email.subdomain);
        expect(message.Text).toMatch(new RegExp(escapeRegExp(label), 'i'));
        expect(message.Text).toMatch(version(4));
        expect(message.Text).toContain(email.error);
        expect(message.Text).toContain(email.url);
      },
    );

    it('B06-AK1: víceřádkový popis chyby s diakritikou dorazí celý', async () => {
      const lines = [
        'Uložení verze selhalo: přístup k úložišti odepřen.',
        'Obnovení: aktuální zůstala verze 2.',
      ];
      const email = sent(failure({ error: lines.join('\n') }));

      await expect(notifier().sendFailure(email)).resolves.toEqual({ status: 'SENT' });

      const { Text } = await waitForMessage(email.to);
      for (const line of lines) expect(Text).toContain(line);
      expect(Text.indexOf(lines[0])).toBeLessThan(Text.indexOf(lines[1]));
    });

    it('Q01a postřeh 2, SVC-07: bez adresy (prototyp nevznikl) e-mail neodkazuje, ale říká, že prototyp nevznikl', async () => {
      const email = sent(failure({ action: 'NOVY_PROTOTYP', versionNumber: 1, url: null }));

      await expect(notifier().sendFailure(email)).resolves.toEqual({ status: 'SENT' });

      const { Text } = await waitForMessage(email.to);
      expect(Text).toContain(email.subdomain);
      expect(Text).toContain('Nový prototyp');
      expect(Text).toMatch(version(1));
      expect(Text).toContain(email.error);
      expect(Text).not.toMatch(/https?:\/\/|proto\.localhost/);
      expect(Text).toMatch(/prototyp nevznikl/i);
    });

    it('B06-AK1: jeden e-mail na jedno volání', async () => {
      const email = sent(failure());

      await notifier().sendFailure(email);
      await waitForMessage(email.to);

      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(await messagesTo(email.to)).toHaveLength(1);
    });
  });

  describe('B06-AK3: chyba odeslání se jen zaloguje', () => {
    it('B06-AK3, SVC-07: nedostupný SMTP: bez výjimky, FAILED, chyba v logu, heslo nikde', async () => {
      const password = `app-password-${randomBytes(6).toString('hex')}`;
      const email = failure();

      const result = await notifier({
        SMTP_PORT: String(await closedPort()),
        SMTP_USER: 'portal@example.test',
        SMTP_PASSWORD: password,
      }).sendFailure(email);

      expectFailed(result);
      expect(logs.problems().length).toBeGreaterThan(0);
      expect(logs.all()).not.toContain(password);
      expect(JSON.stringify(result)).not.toContain(password);
    });

    it('B06-AK3: SMTP server neodpovídá: skončí po NOTIFICATION_TIMEOUT_MS bez výjimky', async () => {
      stub = await startSmtpStub({ behavior: 'silent' });
      const started = Date.now();

      const result = await notifier({
        SMTP_PORT: String(stub.port),
        NOTIFICATION_TIMEOUT_MS: '300',
      }).sendFailure(failure());

      expectFailed(result);
      expect(Date.now() - started).toBeLessThan(3000);
      expect(logs.problems().length).toBeGreaterThan(0);
    });

    /** Waits until the notifier has dropped every connection to the stub. */
    async function expectDisconnected(smtp: SmtpStub): Promise<void> {
      for (let i = 0; i < 20 && smtp.openConnections() > 0; i++)
        await new Promise((resolve) => setTimeout(resolve, 50));
      expect(smtp.openConnections()).toBe(0);
    }

    it('B06-AK3: pomalý SMTP server (každá odpověď po 300 ms): NOTIFICATION_TIMEOUT_MS platí na celé odeslání a spojení se zavře', async () => {
      stub = await startSmtpStub({ replyDelayMs: 300 });
      const started = Date.now();

      const result = await notifier({
        SMTP_PORT: String(stub.port),
        NOTIFICATION_TIMEOUT_MS: '500',
      }).sendFailure(failure());

      const elapsed = Date.now() - started;
      expectFailed(result);
      expect(elapsed).toBeGreaterThanOrEqual(450);
      expect(elapsed).toBeLessThan(1200);
      expect(stub.recipients).toEqual([]);
      expect(logs.problems().length).toBeGreaterThan(0);
      await expectDisconnected(stub);
    });

    it.each(['silent-after-data', 'endless-after-data'] as const)(
      'B06-AK3: server po DATA %s: skončí po NOTIFICATION_TIMEOUT_MS bez výjimky a spojení se zavře',
      async (behavior) => {
        stub = await startSmtpStub({ behavior });
        const email = failure();
        const started = Date.now();

        const result = await notifier({
          SMTP_PORT: String(stub.port),
          NOTIFICATION_TIMEOUT_MS: '300',
        }).sendFailure(email);

        expectFailed(result);
        expect(Date.now() - started).toBeLessThan(2000);
        expect(stub.recipients).toEqual([email.to]);
        expect(stub.commands).toContain('DATA');
        expect(logs.problems().length).toBeGreaterThan(0);
        await expectDisconnected(stub);
      },
    );
  });

  describe('Adresát: jen jedna adresa (FR-15 posílá autorovi změny)', () => {
    it.each([
      ['seznam s čárkou', 'eva@example.test, bcc@example.test'],
      ['seznam se středníkem', 'eva@example.test; bcc@example.test'],
      ['vložená hlavička', 'eva@example.test\r\nBcc: bcc@example.test'],
      ['nový řádek', 'eva@example.test\nbcc@example.test'],
      ['bez zavináče', 'eva'],
    ])('%s: nic se neodešle, FAILED s hláškou a řádek [EMAIL] v logu', async (_case, to) => {
      stub = await startSmtpStub();
      const email = failure({ to });

      const result = await notifier({ SMTP_PORT: String(stub.port) }).sendFailure(email);

      expect(expectFailed(result)).toMatch(/adres/i);
      expect(stub.commands).toEqual([]);
      expect(stub.recipients).toEqual([]);
      const line = logs.problems().find((e) => e.text.includes('[EMAIL]'));
      expect(line?.text).toContain(email.subdomain);
      expect(line?.text).not.toMatch(/[\r\n]/);
    });
  });

  describe('Gmail: smtp.gmail.com:465, TLS a heslo aplikace', () => {
    it('Gmail: SMTP_SECURE=true otevře spojení rovnou přes TLS, Mailpit bez TLS ho nepřijme', async () => {
      const email = sent(failure());

      const result = await notifier({ SMTP_SECURE: 'true', SMTP_PORT: '1025' }).sendFailure(email);

      expectFailed(result);
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(await messagesTo(email.to)).toEqual([]);
    });

    describe('s TLS serverem', () => {
      let untrust: () => void;
      beforeAll(() => (untrust = trustTestCertificate()));
      afterAll(() => untrust());

      it.each([
        ['implicit', 'true'],
        ['starttls', 'false'],
      ] as const)(
        'Gmail: TLS %s: SMTP_USER a SMTP_PASSWORD se použijí k přihlášení až po TLS, heslo není v logu',
        async (mode, secure) => {
          stub = await startSmtpStub({ tls: mode });
          const password = `abcd efgh ijkl ${randomBytes(3).toString('hex')}`;
          const email = failure();

          const result = await notifier({
            SMTP_PORT: String(stub.port),
            SMTP_SECURE: secure,
            SMTP_USER: 'portal@example.test',
            SMTP_PASSWORD: password,
          }).sendFailure(email);

          expect(result).toEqual({ status: 'SENT' });
          expect(stub.logins).toEqual([{ user: 'portal@example.test', password, overTls: true }]);
          expect(stub.recipients).toEqual([email.to]);
          expect(logs.all()).not.toContain(password);
        },
      );

      it('Gmail: server odmítne přihlášení 535 a v odpovědi vrátí heslo: heslo není v logu ani výsledku', async () => {
        stub = await startSmtpStub({ tls: 'implicit', behavior: 'reject-auth' });
        const password = `app-password-${randomBytes(6).toString('hex')}`;

        const result = await notifier({
          SMTP_PORT: String(stub.port),
          SMTP_SECURE: 'true',
          SMTP_USER: 'portal@example.test',
          SMTP_PASSWORD: password,
        }).sendFailure(failure());

        expectFailed(result);
        expect(stub.commands).toContain('AUTH');
        expect(logs.problems().some((e) => e.text.includes('535'))).toBe(true);
        expect(logs.all()).not.toContain(password);
        expect(JSON.stringify(result)).not.toContain(password);
      });
    });

    it('Gmail: server bez STARTTLS (útočník ho z EHLO odstranil): heslo se otevřeně nepošle, FAILED', async () => {
      stub = await startSmtpStub();
      const password = `app-password-${randomBytes(6).toString('hex')}`;

      const result = await notifier({
        SMTP_PORT: String(stub.port),
        SMTP_USER: 'portal@example.test',
        SMTP_PASSWORD: password,
      }).sendFailure(failure());

      expectFailed(result);
      expect(stub.commands).toContain('EHLO');
      expect(stub.commands).not.toContain('AUTH');
      expect(stub.commands).not.toContain('MAIL');
      expect(stub.logins).toEqual([]);
      expect(logs.problems().length).toBeGreaterThan(0);
      expect(logs.all()).not.toContain(password);
    });
  });

  describe('B06-AK4: bez konfigurace jen log', () => {
    it('B06-AK4: prázdný SMTP_HOST: jen řádek [EMAIL] se všemi údaji, nic se neodešle, heslo ne', async () => {
      const password = `app-password-${randomBytes(6).toString('hex')}`;
      const email = sent(failure({ action: 'NAVRAT_VERZE', versionNumber: 1 }));

      const result = await notifier({
        SMTP_HOST: '',
        SMTP_USER: 'portal@example.test',
        SMTP_PASSWORD: password,
      }).sendFailure(email);

      expect(result).toEqual({ status: 'LOGGED' });
      const lines = logs.entries.filter((e) => e.text.includes('[EMAIL]'));
      expect(lines).toHaveLength(1);
      const [{ text }] = lines;
      expect(text).toContain(email.to);
      expect(text).toContain(email.subdomain);
      expect(text).toMatch(/NAVRAT_VERZE|Návrat na verzi/i);
      expect(text).toMatch(version(1));
      expect(text).toContain(email.error);
      expect(text).toContain(email.url);
      expect(logs.all()).not.toContain(password);

      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(await messagesTo(email.to)).toEqual([]);
    });

    it('B06-AK4: konce řádků \\r, U+2028 a U+2029 v popisu chyby nerozdělí záznam [EMAIL]', async () => {
      const parts = ['první', 'druhá', 'třetí', 'čtvrtá', 'pátá'];
      const email = failure({
        error: `${parts[0]}\r${parts[1]}\u2028${parts[2]}\u2029${parts[3]}\r\n${parts[4]}`,
      });

      await notifier({ SMTP_HOST: '' }).sendFailure(email);

      const line = logs.entries.find((e) => e.text.includes('[EMAIL]'));
      expect(line?.text).not.toMatch(/[\r\n\u2028\u2029]/);
      for (const part of parts) expect(line?.text).toContain(part);
    });

    it('Q-B02-4: autor bez e-mailu: nic se neodešle, FAILED a řádek [EMAIL] se všemi údaji', async () => {
      stub = await startSmtpStub();
      const email = failure({ to: '' });

      const result = await notifier({ SMTP_PORT: String(stub.port) }).sendFailure(email);

      expectFailed(result);
      expect(stub.recipients).toEqual([]);
      const line = logs.entries.find((e) => e.text.includes('[EMAIL]'));
      expect(line?.text).toContain(email.subdomain);
      expect(line?.text).toMatch(version(email.versionNumber));
      expect(line?.text).toContain(email.error);
    });
  });
});
