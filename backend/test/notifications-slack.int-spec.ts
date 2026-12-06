import { loadConfig } from '../src/config/config';
import { describeError } from '../src/notifications/notification';
import { SlackNotifier, type SlackMessage } from '../src/notifications/slack-notifier';
import { testEnv } from './harness';
import { captureLogs, type CapturedLogs } from './harness/logs';
import { expectFailed } from './harness/notifications';
import { closedPort, startSlackStub, type SlackStub } from './harness/slack-stub';

const AUTHOR = 'Jan Novák';
const URL_DEMO = 'https://demo-klient.proto.localhost/';

const version = (n: number) => new RegExp(`verze\\W*${n}\\b`, 'i');

function notifier(env: Record<string, string> = {}): SlackNotifier {
  return new SlackNotifier(loadConfig({ ...testEnv, ...env }));
}

const deployment = (
  action: 'NOVY_PROTOTYP' | 'NOVA_VERZE' | 'NAVRAT_VERZE',
  description: string | null = 'Úprava formuláře',
  versionNumber = 3,
): SlackMessage => ({ action, url: URL_DEMO, versionNumber, description, author: AUTHOR });

const deletion: SlackMessage = { action: 'SMAZANI', subdomain: 'demo-klient', author: AUTHOR };

describe('B06: SlackNotifier (SVC-09, FR-18)', () => {
  let stub: SlackStub;
  let logs: CapturedLogs;

  beforeEach(async () => {
    stub = await startSlackStub();
    logs = captureLogs();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await stub.close();
  });

  /** Sends through the stub and returns the only message text it received. */
  async function sendAndRead(message: SlackMessage): Promise<string> {
    await expect(notifier({ SLACK_WEBHOOK_URL: stub.url }).send(message)).resolves.toEqual({
      status: 'SENT',
    });
    const [text] = stub.texts();
    expect(stub.texts()).toHaveLength(1);
    return text;
  }

  describe('B06-AK2: obsah zprávy podle tabulky SVC-09', () => {
    it('AK-17: zpráva jde metodou POST jako JSON s polem text na adresu webhooku', async () => {
      await sendAndRead(deployment('NOVA_VERZE'));

      const [request] = stub.requests;
      expect(request.method).toBe('POST');
      expect(new URL(stub.url).pathname).toBe(request.path);
      expect(request.headers['content-type']).toMatch(/^application\/json/);
      expect(typeof (JSON.parse(request.body) as { text: unknown }).text).toBe('string');
    });

    it.each([
      ['NOVY_PROTOTYP', 'Nový prototyp'],
      ['NOVA_VERZE', 'Nová verze'],
    ] as const)(
      'B06-AK2, AK-17: %s: akce česky, odkaz, číslo verze, autor a popis změny',
      async (action, label) => {
        const text = await sendAndRead(deployment(action, 'Úprava formuláře', 3));

        expect(text).toMatch(new RegExp(label, 'i'));
        expect(text).toContain(URL_DEMO);
        expect(text).toMatch(version(3));
        expect(text).toContain(AUTHOR);
        expect(text).toContain('Úprava formuláře');
      },
    );

    it('B06-AK2, AK-14: návrat na verzi: odkaz, číslo vybrané verze, její popis a autor', async () => {
      const text = await sendAndRead(deployment('NAVRAT_VERZE', 'První návrh', 1));

      expect(text).toMatch(/Návrat na verzi/i);
      expect(text).toContain(URL_DEMO);
      expect(text).toMatch(version(1));
      expect(text).toContain('První návrh');
      expect(text).toContain(AUTHOR);
    });

    it('B06-AK2, AK-15: smazání: subdoména a autor, bez odkazu', async () => {
      const text = await sendAndRead(deletion);

      expect(text).toMatch(/Smazání/i);
      expect(text).toContain('demo-klient');
      expect(text).toContain(AUTHOR);
      expect(text).not.toContain('://');
      expect(text).not.toContain('proto.localhost');
    });

    it.each([
      [
        'NOVY_PROTOTYP',
        deployment('NOVY_PROTOTYP', 'Úprava formuláře', 1),
        `*Nový prototyp*\nOdkaz: ${URL_DEMO}\nVerze: 1\nAutor: ${AUTHOR}\nPopis změny: Úprava formuláře`,
      ],
      [
        'NOVA_VERZE',
        deployment('NOVA_VERZE', 'Úprava formuláře', 3),
        `*Nová verze*\nOdkaz: ${URL_DEMO}\nVerze: 3\nAutor: ${AUTHOR}\nPopis změny: Úprava formuláře`,
      ],
      [
        'NAVRAT_VERZE',
        deployment('NAVRAT_VERZE', 'První návrh', 1),
        `*Návrat na verzi*\nOdkaz: ${URL_DEMO}\nAktuální je verze 1\nAutor: ${AUTHOR}\nPopis verze: První návrh`,
      ],
      ['SMAZANI', deletion, `*Smazání*\nSubdoména: demo-klient\nAutor: ${AUTHOR}`],
    ])(
      'Q01a postřeh 3: %s: akce jako nadpis bez zdvojení „prototypu“',
      async (_action, message, expected) => {
        const text = await sendAndRead(message);

        expect(text).toBe(expected);
        expect(text).not.toMatch(/prototypu/);
      },
    );

    it.each(['NOVY_PROTOTYP', 'NOVA_VERZE', 'NAVRAT_VERZE'] as const)(
      'B06-AK2: %s s popisem null: bez "null" a "undefined", ostatní údaje zůstanou',
      async (action) => {
        const text = await sendAndRead(deployment(action, null, 2));

        expect(text).not.toMatch(/null|undefined/);
        expect(text).toContain(URL_DEMO);
        expect(text).toMatch(version(2));
        expect(text).toContain(AUTHOR);
      },
    );

    it('B06-AK2: víceřádkový popis přijde celý a řádky zůstanou v pořadí', async () => {
      const lines = ['Úprava formuláře', 'Nový krok „Souhrn“', 'Oprava překlepů'];
      const text = await sendAndRead(deployment('NOVA_VERZE', lines.join('\n')));

      const positions = lines.map((line) => text.indexOf(line));
      expect(positions.every((p) => p >= 0)).toBe(true);
      expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    });

    it('B06-AK2: znaky <, > a & z popisu a autora Slack nevykreslí jako zmínku ani odkaz', async () => {
      const text = await sendAndRead({
        action: 'NOVA_VERZE',
        url: URL_DEMO,
        versionNumber: 3,
        description: '<!channel> <https://zlo.example|klikni> a & b',
        author: 'Eva <!here>',
      });

      expect(text).not.toContain('<!channel>');
      expect(text).not.toContain('<!here>');
      expect(text).not.toContain('<https://zlo.example');
      expect(text).toContain('&lt;!channel&gt;');
      expect(text).toContain('&lt;!here&gt;');
      expect(text).toContain('a &amp; b');
    });
  });

  describe('B06-AK3: selhání webhooku se jen zaloguje', () => {
    it('B06-AK3, AK-17: webhook vrátí 500: bez výjimky, FAILED, chyba v logu, URL webhooku nikde', async () => {
      stub.respondWith(500);

      const result = await notifier({ SLACK_WEBHOOK_URL: stub.url }).send(deployment('NOVA_VERZE'));

      expectFailed(result);
      expect(stub.requests).toHaveLength(1);
      expect(logs.problems().some((e) => e.text.includes('500'))).toBe(true);
      expect(logs.all()).not.toContain(stub.token);
      expect(JSON.stringify(result)).not.toContain(stub.token);
    });

    it('B06-AK3: webhook neodpoví: skončí po NOTIFICATION_TIMEOUT_MS bez výjimky', async () => {
      stub.respondWith('hang');
      const started = Date.now();

      const result = await notifier({
        SLACK_WEBHOOK_URL: stub.url,
        NOTIFICATION_TIMEOUT_MS: '300',
      }).send(deployment('NOVA_VERZE'));

      const elapsed = Date.now() - started;
      expectFailed(result);
      expect(elapsed).toBeGreaterThanOrEqual(250);
      expect(elapsed).toBeLessThan(2500);
      expect(logs.problems().length).toBeGreaterThan(0);
      expect(logs.all()).not.toContain(stub.token);
    });

    it('B06-AK3: výchozí timeout je 5 s', async () => {
      stub.respondWith('hang');
      const started = Date.now();

      const result = await notifier({ SLACK_WEBHOOK_URL: stub.url }).send(deletion);

      const elapsed = Date.now() - started;
      expectFailed(result);
      expect(elapsed).toBeGreaterThanOrEqual(4500);
      expect(elapsed).toBeLessThan(8000);
    }, 15000);

    it('B06-AK3: webhook nedostupný (spojení odmítnuto): bez výjimky, chyba v logu, URL nikde', async () => {
      const token = `b06secret-refused-${Date.now()}`;
      const url = `http://127.0.0.1:${await closedPort()}/services/T0/B0/${token}`;

      const result = await notifier({ SLACK_WEBHOOK_URL: url }).send(deletion);

      expectFailed(result);
      expect(logs.problems().length).toBeGreaterThan(0);
      expect(logs.all()).not.toContain(token);
      expect(JSON.stringify(result)).not.toContain(token);
    });

    it('B06-AK3: webhook bez schématu (překlep v konfiguraci): token není v logu ani výsledku', async () => {
      const token = `b06secret-noscheme-${Date.now()}`;

      const result = await notifier({
        SLACK_WEBHOOK_URL: `hooks.example/services/T0/B0/${token}`,
      }).send(deletion);

      expectFailed(result);
      expect(logs.problems().length).toBeGreaterThan(0);
      expect(logs.all()).not.toContain(token);
      expect(JSON.stringify(result)).not.toContain(token);
    });

    it('B06-AK3: localhost se zavřeným portem: důvod (ECONNREFUSED) je v logu, token ne', async () => {
      const token = `b06secret-aggregate-${Date.now()}`;
      const url = `http://localhost:${await closedPort()}/services/T0/B0/${token}`;

      const result = await notifier({ SLACK_WEBHOOK_URL: url }).send(deletion);

      expectFailed(result);
      expect(logs.problems().some((e) => e.text.includes('ECONNREFUSED'))).toBe(true);
      expect(logs.all()).not.toContain(token);
    });

    it('B06-AK3: AggregateError (dual-stack connect odmítnut na ::1 i 127.0.0.1): v důvodu jsou obě chyby', () => {
      const refused = (address: string) =>
        Object.assign(new Error(`connect ECONNREFUSED ${address}`), { code: 'ECONNREFUSED' });
      const error = new TypeError('fetch failed', {
        cause: new AggregateError([refused('::1:9'), refused('127.0.0.1:9')], ''),
      });

      const reason = describeError(error, []);

      expect(reason).toContain('ECONNREFUSED ::1:9');
      expect(reason).toContain('ECONNREFUSED 127.0.0.1:9');
    });
  });

  describe('B06-AK4: bez SLACK_WEBHOOK_URL jen log', () => {
    it('B06-AK4: nová verze: jen řádek [SLACK] s odkazem, verzí, autorem a popisem', async () => {
      const result = await notifier({ SLACK_WEBHOOK_URL: '' }).send(deployment('NOVA_VERZE'));

      expect(result).toEqual({ status: 'LOGGED' });
      const lines = logs.entries.filter((e) => e.text.includes('[SLACK]'));
      expect(lines).toHaveLength(1);
      const [{ text }] = lines;
      expect(text).toMatch(/Nová verze/i);
      expect(text).toContain(URL_DEMO);
      expect(text).toMatch(version(3));
      expect(text).toContain(AUTHOR);
      expect(text).toContain('Úprava formuláře');
      expect(stub.requests).toEqual([]);
    });

    it('B06-AK4: smazání: jen řádek [SLACK] se subdoménou a autorem', async () => {
      const result = await notifier({ SLACK_WEBHOOK_URL: '' }).send(deletion);

      expect(result).toEqual({ status: 'LOGGED' });
      const line = logs.entries.find((e) => e.text.includes('[SLACK]'));
      expect(line?.text).toMatch(/Smazání/i);
      expect(line?.text).toContain('demo-klient');
      expect(line?.text).toContain(AUTHOR);
    });

    it('B06-AK4: konce řádků \\r, U+2028 a U+2029 v popisu nerozdělí záznam [SLACK]', async () => {
      const parts = ['první', 'druhá', 'třetí', 'čtvrtá'];
      const description = `${parts[0]}\r${parts[1]}\u2028${parts[2]}\u2029${parts[3]}`;

      await notifier({ SLACK_WEBHOOK_URL: '' }).send(deployment('NOVA_VERZE', description));

      const line = logs.entries.find((e) => e.text.includes('[SLACK]'));
      expect(line?.text).not.toMatch(/[\r\n\u2028\u2029]/);
      for (const part of parts) expect(line?.text).toContain(part);
    });
  });
});
