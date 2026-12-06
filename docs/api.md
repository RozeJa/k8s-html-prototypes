# Kontrakt API

Platí jen na `PORTAL_HOST`. JSON, časy jako ISO 8601 v UTC. Změnu kontraktu zapsat do
`decisions-log.md` a upravit tento soubor ve stejném ticketu.

## Přihlášení

| Metoda a cesta | Chování |
|---|---|
| `GET /auth/login?returnTo=` | 302 na autorizační endpoint IdP (code + PKCE, state, verifier a `returnTo` v krátké cookie) |
| `GET /auth/callback` | výměna kódu, nastaví session cookie, 302 na `returnTo` přihlášení se stejným state |
| `POST /auth/logout` | smaže session, `200 {"logoutUrl": string \| null}` (end_session IdP) |
| `GET /auth/dev-login?login=&name=&email=` | jen při `AUTH_DEV_LOGIN=true`, nastaví session a 302 na `/`, jinak 404 |
| `GET /api/me` | `200 {"login","name","email"}`, bez session `401` |

- Každá cesta `/api/*` bez session vrací `401 {"message": "Nepřihlášen"}`.
- Požadavek na SPA (`/`, `/prototypy/...`, `/historie`) bez session dostane `302 /auth/login` (FR-01),
  mimo `/` s původní cestou a dotazem: `302 /auth/login?returnTo=%2Fhistorie%3Fod%3D...`.
  Statické soubory FE (`/assets/*`) jdou bez session.
- `returnTo` je relativní cesta portálu: začíná jedním `/` (ne `//`, ne `/\`), jen tisknutelné ASCII
  (cesta jak ji posílá prohlížeč, procentově kódovaná), nejvýš 512 znaků. Cokoli jiného (chybí,
  absolutní adresa, schéma) vede po přihlášení na `/`. FE při `401` přesměruje na
  `/auth/login?returnTo=<encodeURIComponent(pathname + search)>`.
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
  prototypeId: string; subdomain: string; url: string | null;   // null, když subdoména nic neobsluhuje (úspěšné smazání)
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
| `POST /api/prototypes` | multipart: `subdomain`, `archive` (soubor), `description?`, `simulate?` | `200 DeployResult`, kontrola neprošla `422 {errors: CheckError[], total: number}` |
| `POST /api/prototypes/:id/versions` | multipart: `archive`, `description?`, `simulate?` | jako výše |
| `POST /api/prototypes/:id/current-version` | `{ versionNumber, simulate? }` | `200 DeployResult`, verze už je aktuální `409`, neexistuje `404`, neplatný vstup `400`, změnu teď nelze provést `503` |
| `DELETE /api/prototypes/:id` | `{ simulate? }` nebo bez těla | `200 DeployResult`, prototyp neexistuje `404`, neplatný vstup `400`, změnu teď nelze provést `503` |
| `GET /api/history` | query `subdomain?`, `from?`, `to?` (ISO, interval `[from, to)`) | `{ entries: HistoryEntry[], summary: { total, failed } }` |
| `GET /api/history/subdomains` | - | `string[]` všech subdomén v historii včetně smazaných prototypů |

- `description` nad 500 znaků: `400`. FE delší text vůbec nepustí (AK-30).
  Backend před kontrolou délky a uložením převede `\r\n` na `\n`: prohlížeč v multipartu posílá
  každý konec řádku jako `\r\n`, takže 500znakový víceřádkový popis by jinak měl přes 500.
- `422`: `total` je skutečný počet porušení (chyby subdomény i archivu). Při `total` do 101 nese
  `errors` všechny chyby a `total === errors.length`. Při `total` od 102 nese `errors` prvních 100
  chyb v obvyklém pořadí (subdoména, pak archiv podle pravidla a cesty) a na konci jednu souhrnnou
  `{ rule, file: null, message: "… a další N chyby." / "… a dalších N chyb." }` (N = `total - 100`,
  vždy aspoň 2, `rule` = pravidlo, kterého je mezi vynechanými nejvíc, při shodě dřívější v pořadí
  K1-K6). Souhrnná položka se do `total` nepočítá. Souhrn pozná FE jen podle `total > errors.length`,
  `file: null` mají i S1-S3, K1-K3. Omezení je kvůli NFR-04 (FR-07 chce všechny chyby najednou).
- S1 je vždy nejvýš jedna chyba. `message` skládá věty podle porušení v tomto pořadí, oddělené mezerou:
  „Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.“, „Subdoména musí mít 1 až 63
  znaků.“, „Subdoména nesmí začínat ani končit pomlčkou.“ Backend subdoménu neořezává, mezeru
  na kraji ořízne FE před odesláním.
- `simulate` bez `DEMO_FAULTS=true`: `400`.
- Neúspěšné nasazení (nedostupnost, chyba zápisu) je obchodní výsledek: `200` s `outcome: 'NEUSPECH'`.
  `currentVersionNumber` a `url` popisují skutečný stav i tehdy, když obnovení (SVC-06) selže
  (např. subdoména dál obsluhuje neúspěšnou verzi, protože se nepodařilo vrátit ukazatel).
- Databáze nedostupná během kontroly: `503 {"message": "Kontrolu nelze dokončit, zkuste to znovu."}`.
- Chyby validace mimo kontrolu archivu: `400 {"message": string}`.
- `current-version`: `versionNumber` musí být JSON celé číslo od 1 do `2^53 - 1`, jinak
  `400 {"message": "Číslo verze musí být celé číslo od 1."}` (i `1e300`, které by se v hlášce 404
  vypsalo jako `1e+300`). Číslo, které neexistuje: `404 {"message": "Verze N neexistuje."}`.
- Změny téhož prototypu (nahrání, návrat, smazání) běží po jedné a další čekají. `503 {"message":
  "Změnu teď nelze provést, zkuste to znovu."}`, když databáze při změně nebo při čtení prototypu
  a verze (návrat, smazání) neodpoví, na předchozí změnu by se čekalo déle než
  `CHANGE_LOCK_TIMEOUT_MS`, v procesu čeká nebo běží už `MAX_PENDING_CHANGES` změn, nebo se proces
  ukončuje. Nic se nezmění a do historie nic nepřibude.
- `current-version` a `DELETE` s neprázdným tělem jiného typu než `application/json`:
  `415 {"message": "Tělo požadavku musí být ve formátu JSON."}`, nic se neprovede.
- Tělo `application/json`, které není platný JSON (všechny cesty):
  `400 {"message": "Tělo požadavku není platný JSON."}`. Chybová těla mají jen pole z tohoto
  kontraktu, nikdy `statusCode` ani `error`.
