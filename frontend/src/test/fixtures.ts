// Sdílená data pro testy a pro MSW v prohlížeči, tvar podle docs/api.md.
import type {
  CheckFailedResponse,
  Config,
  DeployResult,
  HistoryEntry,
  Me,
  PrototypeDetail,
  PrototypeListItem,
  Step,
  StepName,
} from '../api/types';

export const config: Config = {
  domain: 'proto.localhost',
  portalHost: 'portal.proto.localhost',
  maxDescriptionLength: 500,
  maxArchiveBytes: 1024 * 1024 * 1024,
  demoFaults: false,
};

export const me: Me = { login: 'jnovak', name: 'Jan Novák', email: 'jan.novak@firma.cz' };

export const logoutUrl =
  'http://localhost:8080/realms/prototypy/protocol/openid-connect/logout?client_id=portal';

const url = (subdomain: string) => `https://${subdomain}.${config.domain}/`;

// demo-klient odpovídá AK-20 a AK-21: verze 1 až 3, aktuální 2 (nahrál jnovak 1. 11.), 4 záznamy historie.
export const demoKlient: PrototypeDetail = {
  id: 'p-demo-klient',
  subdomain: 'demo-klient',
  url: url('demo-klient'),
  createdBy: 'jnovak',
  createdAt: '2026-10-20T08:00:00Z',
  currentVersionNumber: 2,
  versions: [
    {
      number: 3,
      uploadedBy: 'pdvorak',
      uploadedAt: '2026-11-03T10:15:00Z',
      description: 'Nový ceník',
      sizeBytes: 13_002_342,
      fileCount: 42,
      current: false,
    },
    {
      number: 2,
      uploadedBy: 'jnovak',
      uploadedAt: '2026-11-01T13:05:00Z',
      description: 'Úprava formuláře',
      sizeBytes: 12_582_912,
      fileCount: 40,
      current: true,
    },
    {
      number: 1,
      uploadedBy: 'jnovak',
      uploadedAt: '2026-10-20T08:00:00Z',
      description: null,
      sizeBytes: 524_288,
      fileCount: 3,
      current: false,
    },
  ],
  history: [
    historyEntry('h4', '2026-11-04T07:45:00Z', 'pdvorak', 'demo-klient', 'NAVRAT_VERZE', 2),
    historyEntry('h3', '2026-11-03T10:15:00Z', 'pdvorak', 'demo-klient', 'NOVA_VERZE', 3),
    historyEntry('h2', '2026-11-01T13:05:00Z', 'jnovak', 'demo-klient', 'NOVA_VERZE', 2),
    historyEntry('h1', '2026-10-20T08:00:00Z', 'jnovak', 'demo-klient', 'NOVY_PROTOTYP', 1),
  ],
};

export const demoB: PrototypeDetail = {
  id: 'p-demo-b',
  subdomain: 'demo-b',
  url: url('demo-b'),
  createdBy: 'pdvorak',
  createdAt: '2026-11-12T09:30:00Z',
  currentVersionNumber: 1,
  versions: [
    {
      number: 1,
      uploadedBy: 'pdvorak',
      uploadedAt: '2026-11-12T09:30:00Z',
      description: 'První verze',
      sizeBytes: 2_048,
      fileCount: 1,
      current: true,
    },
  ],
  history: [
    historyEntry(
      'h7',
      '2026-11-20T15:00:00Z',
      'pdvorak',
      'demo-b',
      'NOVA_VERZE',
      2,
      'Prototyp na subdoméně neodpověděl (HTTP 500).',
    ),
    historyEntry('h6', '2026-11-12T09:30:00Z', 'pdvorak', 'demo-b', 'NOVY_PROTOTYP', 1),
  ],
};

export const prototypeDetails: PrototypeDetail[] = [demoB, demoKlient];

/** Seřazené podle subdomény, smazaný demo-stary v seznamu není (AK-20). */
export const prototypes: PrototypeListItem[] = prototypeDetails.map(toListItem);

/** Celá historie od nejnovějšího, včetně smazaného prototypu demo-stary. */
export const history: HistoryEntry[] = [
  ...demoB.history,
  ...demoKlient.history,
  historyEntry('h5', '2026-10-28T12:00:00Z', 'jnovak', 'demo-stary', 'SMAZANI', null),
  historyEntry('h0', '2026-10-05T11:20:00Z', 'jnovak', 'demo-stary', 'NOVY_PROTOTYP', 1),
].sort((a, b) => b.time.localeCompare(a.time));

export function toListItem(p: PrototypeDetail): PrototypeListItem {
  const current = p.versions.find((v) => v.current);
  return {
    id: p.id,
    subdomain: p.subdomain,
    url: p.url,
    currentVersion: current
      ? { number: current.number, uploadedBy: current.uploadedBy, uploadedAt: current.uploadedAt }
      : null,
  };
}

export function historyEntry(
  id: string,
  time: string,
  user: string,
  subdomain: string,
  action: HistoryEntry['action'],
  versionNumber: number | null,
  error: string | null = null,
): HistoryEntry {
  return {
    id,
    time,
    user,
    prototypeId: `p-${subdomain}`,
    subdomain,
    action,
    versionNumber,
    outcome: error ? 'NEUSPECH' : 'USPECH',
    error,
  };
}

const ok = (name: StepName, detail: string | null = null): Step => ({ name, status: 'OK', detail });
const failed = (name: StepName, detail: string): Step => ({ name, status: 'CHYBA', detail });

const unavailable = 'Prototyp na subdoméně neodpověděl (HTTP 500).';

export const deployResults = {
  newPrototypeOk: {
    outcome: 'USPECH',
    action: 'NOVY_PROTOTYP',
    prototypeId: 'p-demo-novy',
    subdomain: 'demo-novy',
    url: url('demo-novy'),
    versionNumber: 1,
    currentVersionNumber: 1,
    error: null,
    warnings: [],
    steps: [
      ok('Zkontrolovat archiv a subdoménu'),
      ok('Uložit archiv jako novou verzi', 'Verze 1, 3 soubory'),
      ok('Otestovat dostupnost na subdoméně', 'HTTP 200'),
      ok('Zapsat změnu do historie nasazení'),
      ok('Odeslat notifikaci do Slacku'),
    ],
  },
  newPrototypeUnavailable: {
    outcome: 'NEUSPECH',
    action: 'NOVY_PROTOTYP',
    prototypeId: 'p-demo-novy',
    subdomain: 'demo-novy',
    url: null,
    versionNumber: 1,
    currentVersionNumber: null,
    error: unavailable,
    warnings: [],
    steps: [
      ok('Zkontrolovat archiv a subdoménu'),
      ok('Uložit archiv jako novou verzi', 'Verze 1, 3 soubory'),
      failed('Otestovat dostupnost na subdoméně', 'HTTP 500'),
      ok('Obnovit předchozí stav a zapsat chybu do historie'),
      ok('Poslat e-mail o chybě autorovi změny'),
    ],
  },
  newVersionOk: {
    outcome: 'USPECH',
    action: 'NOVA_VERZE',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: demoKlient.url,
    versionNumber: 4,
    currentVersionNumber: 4,
    error: null,
    warnings: [],
    steps: [
      ok('Zkontrolovat archiv a subdoménu'),
      ok('Uložit archiv jako novou verzi', 'Verze 4, 42 souborů'),
      ok('Otestovat dostupnost na subdoméně', 'HTTP 200'),
      ok('Zapsat změnu do historie nasazení'),
      ok('Odeslat notifikaci do Slacku'),
    ],
  },
  /** SVC-08 selhal: změna platí, jen chybí záznam v historii. */
  newVersionHistoryFailed: {
    outcome: 'USPECH',
    action: 'NOVA_VERZE',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: demoKlient.url,
    versionNumber: 4,
    currentVersionNumber: 4,
    error: null,
    warnings: ['Záznam v historii se nepodařilo zapsat.'],
    steps: [
      ok('Zkontrolovat archiv a subdoménu'),
      ok('Uložit archiv jako novou verzi', 'Verze 4, 42 souborů'),
      ok('Otestovat dostupnost na subdoméně', 'HTTP 200'),
      failed('Zapsat změnu do historie nasazení', 'Databáze neodpověděla.'),
      ok('Odeslat notifikaci do Slacku'),
    ],
  },
  newVersionWriteFailed: {
    outcome: 'NEUSPECH',
    action: 'NOVA_VERZE',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: demoKlient.url,
    versionNumber: 4,
    currentVersionNumber: 2,
    error: 'Archiv se nepodařilo uložit do úložiště. Aktuální zůstává verze 2.',
    warnings: [],
    steps: [
      ok('Zkontrolovat archiv a subdoménu'),
      failed('Uložit archiv jako novou verzi', 'Úložiště odmítlo zápis.'),
      ok('Obnovit předchozí stav a zapsat chybu do historie'),
      ok('Poslat e-mail o chybě autorovi změny'),
    ],
  },
  rollbackOk: {
    outcome: 'USPECH',
    action: 'NAVRAT_VERZE',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: demoKlient.url,
    versionNumber: 1,
    currentVersionNumber: 1,
    error: null,
    warnings: [],
    steps: [
      ok('Nastavit vybranou verzi jako aktuální', 'Verze 1'),
      ok('Otestovat dostupnost na subdoméně', 'HTTP 200'),
      ok('Zapsat změnu do historie nasazení'),
      ok('Odeslat notifikaci do Slacku'),
    ],
  },
  rollbackUnavailable: {
    outcome: 'NEUSPECH',
    action: 'NAVRAT_VERZE',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: demoKlient.url,
    versionNumber: 1,
    currentVersionNumber: 2,
    error: unavailable,
    warnings: [],
    steps: [
      ok('Nastavit vybranou verzi jako aktuální', 'Verze 1'),
      failed('Otestovat dostupnost na subdoméně', 'HTTP 500'),
      ok('Obnovit předchozí stav a zapsat chybu do historie'),
      ok('Poslat e-mail o chybě autorovi změny'),
    ],
  },
  deleteOk: {
    outcome: 'USPECH',
    action: 'SMAZANI',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: null,
    versionNumber: null,
    currentVersionNumber: null,
    error: null,
    warnings: [],
    steps: [
      ok('Smazat prototyp a uvolnit subdoménu', 'Smazáno 85 objektů'),
      ok('Zapsat změnu do historie nasazení'),
      ok('Odeslat notifikaci do Slacku'),
    ],
  },
  /** SVC-08 u smazání: prototyp je pryč, záznam v historii chybí a Slack selhal. */
  deleteWithWarnings: {
    outcome: 'USPECH',
    action: 'SMAZANI',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: null,
    versionNumber: null,
    currentVersionNumber: null,
    error: null,
    warnings: ['Záznam v historii se nepodařilo zapsat.'],
    steps: [
      ok('Smazat prototyp a uvolnit subdoménu', 'Smazáno 85 objektů'),
      failed('Zapsat změnu do historie nasazení', 'Databáze neodpověděla.'),
      failed('Odeslat notifikaci do Slacku', 'webhook vrátil HTTP 500'),
    ],
  },
  deleteFailed: {
    outcome: 'NEUSPECH',
    action: 'SMAZANI',
    prototypeId: demoKlient.id,
    subdomain: demoKlient.subdomain,
    url: demoKlient.url,
    versionNumber: null,
    currentVersionNumber: 2,
    error: 'Soubory prototypu se nepodařilo smazat z úložiště. Prototyp zůstává.',
    warnings: [],
    steps: [failed('Smazat prototyp a uvolnit subdoménu', 'Úložiště odmítlo mazání.')],
  },
} satisfies Record<string, DeployResult>;

/** 422 z kontroly, odpovídá AK-07 a AK-03. */
export const checkErrors = {
  errors: [
    {
      rule: 'S1',
      file: null,
      message: 'Subdoména smí obsahovat jen malá písmena bez diakritiky, číslice a pomlčku.',
    },
    { rule: 'K5', file: '.env', message: 'Soubor .env do prototypu nepatří.' },
    { rule: 'K5', file: 'node_modules/', message: 'Složka node_modules/ do prototypu nepatří.' },
    { rule: 'K4', file: '.env', message: 'Přípona souboru není povolená.' },
  ],
  total: 4,
} satisfies CheckFailedResponse;

/** 422 nad limitem: backend pošle prvních 100 chyb a souhrnnou položku, `total` nese skutečný počet. */
export const truncatedCheckErrors = {
  errors: [
    ...Array.from({ length: 100 }, (_, i) => ({
      rule: 'K5' as const,
      file: `node_modules/balicek-${i + 1}/`,
      message: `Složka node_modules/balicek-${i + 1}/ do prototypu nepatří.`,
    })),
    { rule: 'K5', file: null, message: '… a dalších 51 chyb.' },
  ],
  total: 151,
} satisfies CheckFailedResponse;

/** Archiv `.zip` dané velikosti v bajtech, obsah na kontrolu FE nemá vliv. */
export function zipFile(name = 'demo.zip', sizeBytes = 2048): File {
  return new File(['x'.repeat(sizeBytes)], name, { type: 'application/zip' });
}
