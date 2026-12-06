# Kontrakt API

Platí jen na `PORTAL_HOST`. JSON, časy jako ISO 8601 v UTC. Změnu kontraktu zapsat do
`decisions-log.md` a upravit tento soubor ve stejném ticketu.

## Přihlášení

| Metoda a cesta | Chování |
|---|---|
| `GET /auth/login` | 302 na autorizační endpoint IdP (code + PKCE, state a verifier v krátké cookie) |
| `GET /auth/callback` | výměna kódu, nastaví session cookie, 302 na `/` |
| `POST /auth/logout` | smaže session, `200 {"logoutUrl": string \| null}` (end_session IdP) |
| `GET /auth/dev-login?login=&name=&email=` | jen při `AUTH_DEV_LOGIN=true`, nastaví session a 302 na `/`, jinak 404 |
| `GET /api/me` | `200 {"login","name","email"}`, bez session `401` |

- Každá cesta `/api/*` bez session vrací `401 {"message": "Nepřihlášen"}`.
- Požadavek na SPA (`/`, `/prototypy/...`, `/historie`) bez session dostane `302 /auth/login` (FR-01).
  Statické soubory FE (`/assets/*`) jdou bez session.
- Měnící požadavky (`POST`, `DELETE`) na `/api/*` a `POST /auth/logout` bez hlavičky `X-Portal-Request: 1`
  vrací `403`.

## Typy

```ts
type Login = string;

interface CurrentVersionSummary { number: number; uploadedBy: Login; uploadedAt: string }

interface PrototypeListItem {
  id: string; subdomain: string; url: string;          // url = https://<sub>.<doména>/
  currentVersion: CurrentVersionSummary | null;
}

interface Version {
  number: number; uploadedBy: Login; uploadedAt: string;
  description: string | null; sizeBytes: number; fileCount: number; current: boolean;
}

type Action = 'NOVY_PROTOTYP' | 'NOVA_VERZE' | 'NAVRAT_VERZE' | 'SMAZANI';
type Outcome = 'USPECH' | 'NEUSPECH';

interface HistoryEntry {
  id: string; time: string; user: Login; prototypeId: string; subdomain: string;
  action: Action; versionNumber: number | null; outcome: Outcome; error: string | null;
}

interface PrototypeDetail {
  id: string; subdomain: string; url: string; createdBy: Login; createdAt: string;
  currentVersionNumber: number | null;
  versions: Version[];          // seřazené od nejvyššího čísla
  history: HistoryEntry[];      // seřazené od nejnovějšího
}

interface CheckError { rule: 'K1'|'K2'|'K3'|'K4'|'K5'|'K6'|'S1'|'S2'|'S3'; file: string | null; message: string }

type StepName =
  | 'Zkontrolovat archiv a subdoménu'
  | 'Uložit archiv jako novou verzi'
  | 'Nastavit vybranou verzi jako aktuální'
  | 'Smazat prototyp a uvolnit subdoménu'
  | 'Otestovat dostupnost na subdoméně'
  | 'Obnovit předchozí stav a zapsat chybu do historie'
  | 'Poslat e-mail o chybě autorovi změny'
  | 'Zapsat změnu do historie nasazení'
  | 'Odeslat notifikaci do Slacku';

interface Step { name: StepName; status: 'OK' | 'CHYBA'; detail: string | null }

interface DeployResult {
  outcome: Outcome; action: Action;
  prototypeId: string; subdomain: string; url: string | null;   // null u smazání
  versionNumber: number | null;     // nová / vybraná verze; u neúspěchu číslo, které se nepovedlo
  currentVersionNumber: number | null;  // co subdoména vrací po dokončení
  error: string | null;             // srozumitelná hláška pro uživatele u NEUSPECH
  warnings: string[];               // např. "Záznam v historii se nepodařilo zapsat." (SVC-08)
  steps: Step[];                    // v pořadí, v jakém proběhly
}

type Simulate = 'NEDOSTUPNOST' | 'CHYBA_ZAPISU' | 'CHYBA_MAZANI';
```

## Endpointy

| Metoda a cesta | Vstup | Odpověď |
|---|---|---|
| `GET /api/config` | - | `{ domain, portalHost, maxDescriptionLength: 500, maxArchiveBytes, demoFaults: boolean }` |
| `GET /api/prototypes` | - | `PrototypeListItem[]`, jen `AKTIVNI`, podle subdomény |
| `GET /api/prototypes/:id` | - | `PrototypeDetail`, smazaný nebo neexistující `404` |
| `POST /api/prototypes` | multipart: `subdomain`, `archive` (soubor), `description?`, `simulate?` | `200 DeployResult`, kontrola neprošla `422 {errors: CheckError[]}` |
| `POST /api/prototypes/:id/versions` | multipart: `archive`, `description?`, `simulate?` | jako výše |
| `POST /api/prototypes/:id/current-version` | `{ versionNumber, simulate? }` | `200 DeployResult`, verze už je aktuální `409`, neexistuje `404` |
| `DELETE /api/prototypes/:id` | `{ simulate? }` | `200 DeployResult` |
| `GET /api/history` | query `subdomain?`, `from?`, `to?` (ISO, interval `[from, to)`) | `{ entries: HistoryEntry[], summary: { total, failed } }` |
| `GET /api/history/subdomains` | - | `string[]` všech subdomén v historii včetně smazaných prototypů |

- `description` nad 500 znaků: `400`. FE delší text vůbec nepustí (AK-30).
  Backend před kontrolou délky a uložením převede `\r\n` na `\n`: prohlížeč v multipartu posílá
  každý konec řádku jako `\r\n`, takže 500znakový víceřádkový popis by jinak měl přes 500.
- `simulate` bez `DEMO_FAULTS=true`: `400`.
- Neúspěšné nasazení (nedostupnost, chyba zápisu) je obchodní výsledek: `200` s `outcome: 'NEUSPECH'`.
- Databáze nedostupná během kontroly: `503 {"message": "Kontrolu nelze dokončit, zkuste to znovu."}`.
- Chyby validace mimo kontrolu archivu: `400 {"message": string}`.
