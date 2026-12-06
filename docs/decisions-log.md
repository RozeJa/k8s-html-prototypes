# Deník rozhodnutí

Co subagent nebo hlavní agent rozhodl sám, protože zadání ani plán to neurčují. Jen doplňovat,
nikdy nepřepisovat. Pozdější změnu zapsat jako nový záznam s odkazem na původní.

Formát:

```
## YYYY-MM-DD <ticket> <krátký název>
**Kdo:** be-dev / fe-dev / hlavní agent
**Rozhodnutí:** ...
**Proč:** ...
**Alternativy:** ...
**Stav:** čeká na potvrzení / potvrzeno Janem YYYY-MM-DD
```

## 2026-12-06 plán Identifikátory anglicky, výčty podle zadání
**Kdo:** hlavní agent
**Rozhodnutí:** kód a API anglicky (`Prototype`, `versionNumber`), hodnoty výčtů a názvy kroků
přesně podle T5 a BPMN (`NOVY_PROTOTYP`, „Uložit archiv jako novou verzi“).
**Proč:** výčty a kroky se objevují v AK a v UI, přímá dohledatelnost k zadání; zbytek je běžná
konvence kódu.
**Stav:** čeká na potvrzení

## 2026-12-06 plán Simulace chyb přepínačem DEMO_FAULTS
**Kdo:** hlavní agent
**Rozhodnutí:** viz `plan.md`, odstavec Simulace chyb.
**Proč:** AK-12, 13, 22, 26, 27 vyžadují simulaci a na nasazené aplikaci je jinak nejde předvést.
**Alternativy:** druhý S3 klíč jen pro čtení (realističtější, ale další krok na infře).
**Stav:** čeká na potvrzení

## 2026-12-06 plán Nasazení bez registry
**Kdo:** hlavní agent podle Jana („ideálně bez registry“)
**Rozhodnutí:** `docker save` a import do containerd na workerech, `imagePullPolicy: IfNotPresent`.
**Proč:** registry v homelabu zatím není.
**Cena:** import ručně na každý worker při každém vydání; pod naplánovaný na worker bez image nenastartuje.
**Stav:** čeká na potvrzení

## 2026-12-06 plán Realm Keycloaku
**Kdo:** Jan
**Rozhodnutí:** realm `prototypy`. Do produkce jde bez účtů, účty si Jan spravuje sám. Testovací
účty jen v lokálním docker compose.
**Stav:** potvrzeno Janem 2026-12-06

## 2026-12-06 F01 Verze nástrojů FE
**Kdo:** fe-dev
**Rozhodnutí:** aktuální stabilní verze (Vite 8, React 19.3, React Router 8, MUI 9, TanStack Query 5,
Vitest 5, MSW 3, jsdom 31, ESLint 10), ale TypeScript `~6.0.3` místo 7.0.
**Proč:** `typescript-eslint` 8.74 má peer `typescript <6.1`. jsdom 31 deklaruje Node `^24.15`,
s lokálním 24.12 funguje jen s varováním EBADENGINE.
**Alternativy:** TS 7 bez typově informovaného lintu.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Formát času, velikosti a množného čísla
**Kdo:** fe-dev
**Rozhodnutí:** čas v místním čase prohlížeče jako `Intl` `cs-CZ`: `1. 11. 2026 14:05`, hodina bez
úvodní nuly (`6. 1. 2026 0:07`), obyčejné mezery. Velikost v násobcích 1024 s jednotkami
`B`, `kB`, `MB`, `GB`, nejvýš jedno desetinné místo s čárkou, `,0` se nepíše (`1 GB`, `12,4 MB`).
Tvary podle `Intl.PluralRules('cs')`: 1, 2 až 4, ostatní (i `21 změn`, `22 změn`).
Funkce `formatDateTime`, `formatSize`, `plural(count, one, few, many)` v `frontend/src/format.ts`.
**Proč:** design dává jen příklady; české zvyklosti a `Intl` pokrývají zbytek bez vlastních tabulek.
Násobky 1024 kvůli limitu 1 GB (NFR-04), který backend nejspíš počítá binárně.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Lišta a záložky v testech
**Kdo:** fe-dev
**Rozhodnutí:** lišta je element `header` (role `banner`), záložky jsou odkazy, aktivní nese
`aria-current`, „Odhlásit“ je tlačítko. Záložka „Prototypy“ je aktivní i na `/prototypy/*`.
**Proč:** testy hledají prvky podle rolí; detail a formuláře patří pod sekci Prototypy.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Test tématu přes vypočtené styly
**Kdo:** fe-dev
**Rozhodnutí:** `src/theme.test.tsx` vykreslí komponenty MUI v `AppProviders` a kontroluje
`getComputedStyle` (jsdom styly z emotion počítá): pozadí `paper`, text `ink`, písmo IBM Plex Sans,
primární tlačítko `ink`/`paper`, zaoblení 2px, žádné stíny ani u dialogu (ten má vlastní elevation 24).
**Proč:** AK 4 ticketu hlídá reviewer na snímku, test chytí návrat k výchozímu vzhledu MUI dřív.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Testovací infrastruktura FE
**Kdo:** fe-dev
**Rozhodnutí:**
- Fixtures (`src/test/fixtures.ts`) a výchozí handlery (`src/test/handlers.ts`) sdílí testy i MSW
  v prohlížeči (`VITE_MSW=true npm run dev`, kvůli tomu `public/mockServiceWorker.js`; v produkci
  se nikdy neregistruje, import je jen pod `import.meta.env.DEV`).
- Handlery měnících požadavků vrací bez `X-Portal-Request: 1` stav 403 jako backend.
- `GET /api/history` v handleru filtruje podle `subdomain`, `from`, `to` jako backend, souhrn počítá z výsledku.
- `window.location.assign` v jsdom nejde špehovat, `mockLocationAssign()` nahradí `location` přes `vi.stubGlobal`.
- `renderApp(path)` vykreslí celé routy s providery jako `main.tsx`.
- Testy běží v `TZ=Europe/Prague`.
- Pozor pro F03: `FormData` se souborem `File` z jsdom poslaný přes `fetch` do MSW v Node zatuhne
  (čtení těla nikdy neskončí). Test hlavičky v F01 proto posílá multipart jen s textovými poli.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Proxy Vite dev serveru
**Kdo:** fe-dev
**Rozhodnutí:** `/api` a `/auth` jdou na `PORTAL_BACKEND_URL` (výchozí `http://portal.proto.localhost:3000`)
s `changeOrigin`, aby backend v hlavičce Host viděl portál.
**Stav:** čeká na potvrzení

## 2026-12-06 B01 Verze nástrojů BE
**Kdo:** be-dev
**Rozhodnutí:** NestJS 12.6, Prisma 7.10.1, Jest 30 + ts-jest 29, TypeScript `~6.0.3`, ESLint 10,
Keycloak 26.8.2, Mailpit v1.34.1, Postgres 18.7 a Garage v2.6.0 podle ticketu. Projekt backendu je
CommonJS jako oficiální šablona Nest 12; balíčky Nest jsou ESM a Jest je načte přes `require(esm)`,
proto testy běží s `NODE_OPTIONS=--experimental-vm-modules`.
**Proč:** npm tag `latest` u `prisma` ukazuje na 8.0.0-rc, stabilní je 7.10.1. TypeScript 7 nemá JS API,
`typescript-eslint` a `ts-jest` chtějí `<6.1` a `<7`.
**Alternativy:** backend jako ESM a Vitest (šablona Nest `ts-esm`), ale stack v CLAUDE.md je Jest.
**Stav:** čeká na potvrzení

## 2026-12-06 B01 Lokální stack v docker compose
**Kdo:** be-dev
**Rozhodnutí:**
- Porty jen na 127.0.0.1: Postgres 5433 (5432 je na stroji obsazený jiným projektem), Garage S3 3900,
  Keycloak 8080, Mailpit 1025 a 8025. Admin API Garage (3903) ven vystavené není.
- Image Garage nemá shell, proto init (layout, import pevného klíče, buckety `prototypes`
  a `prototypes-test`, práva) běží jako jednorázový kontejner `node:24-alpine` proti admin API.
  Každý krok nejdřív zjistí stav, opakované spuštění nic nemění.
- Realm v `deploy/keycloak/realm-prototypy.json` nemá účty, tajemství klienta ani redirect URI.
  Lokálně je doplní `docker/keycloak/init.mjs` přes admin API: tajemství `portal-dev-secret`,
  redirect `http://portal.proto.localhost:3000/auth/callback`, post-logout `http://portal.proto.localhost:3000/*`,
  účty `jnovak`, `pdvorak`, `mspravce` s heslem `heslo`. Produkční redirect nastaví správce (runbook D01).
- Keycloak bez volume (H2 v kontejneru), `KC_HOSTNAME=http://localhost:8080`, aby issuer byl stejný
  pro prohlížeč i aplikaci na hostu.
- Testovací databáze `prototypy_test` ve stejném Postgresu, založí ji init skript při prvním startu.
**Proč:** ticket chce idempotentní init a realm použitelný v produkci beze změn.
**Stav:** čeká na potvrzení

## 2026-12-06 B01 Datový model a migrace
**Kdo:** be-dev
**Rozhodnutí:** tabulky a sloupce s názvy z Prisma (`"Prototype"`, `"HistoryEntry"."time"`, `"user"`
podle `api.md`). `currentVersionId` je unikátní cizí klíč s `ON DELETE SET NULL`, aby šla smazat
neúspěšná verze 1 (SVC-06). Verze a historie odkazují na prototyp s `RESTRICT`, prototyp se z DB
nemaže. Indexy na `HistoryEntry(time)` a `HistoryEntry(subdomain)` kvůli filtru historie.
Základní migrace `20261206170000_init` je vygenerovaná ze schématu, částečný index a trigger
přidá další migrace. Prisma klient se generuje do `backend/src/generated` (v `.gitignore`)
při `npm install` a `build`.
**Stav:** čeká na potvrzení

## 2026-12-06 B01 Kontrakt konfigurace a harness
**Kdo:** be-dev
**Rozhodnutí:**
- `loadConfig(env): AppConfig` v `backend/src/config/config.ts`, tvar určuje typ `AppConfig`. Prázdná
  hodnota znamená nenastaveno (v `.env.example` jsou prázdné řádky). Povinné: `PROTOTYPE_DOMAIN`,
  `DATABASE_URL`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `OIDC_ISSUER`,
  `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `SESSION_SECRET`. Prázdné `SMTP_HOST` a `SLACK_WEBHOOK_URL`
  dají `null` (jen log, plán).
- AK 3 ticketu ověřuje test spuštěním `src/main.ts` jako podprocesu (ts-node, transpile-only) a kontrolním
  testem, že s úplnou konfigurací aplikace nastartuje.
- `configureApp(app)` v `src/app.setup.ts` volá `main.ts` i `createTestApp()`, aby testy běžely nad
  stejně nastavenou aplikací.
- Harness proměnné prostředí přepisuje, nedoplňuje: `DATABASE_URL` z shellu nesmí vést k úklidu
  vývojové databáze. Testy běží sériově (sdílená DB a bucket), úklid před každým testem.
- Testy pojmenované `B01-AKn`, aby se nepletly s AK-nn ze zadání T5.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Rozvržení lišty a obsahu
**Kdo:** fe-dev
**Rozhodnutí:** záložky jsou uvnitř `header` pod řádkem s názvem a uživatelem. Celá lišta má jednu
linku 1px `rule` dole, podtržení aktivní záložky (2px `ink`) leží přímo na ní. Lišta i obsah mají
stejný kontejner: šířka obsahu 1120px, okraj 32px, zarovnaný vlevo, ne na střed. Login v mono
s celým jménem v `title`, „Odhlásit“ jako textové tlačítko `inkMuted`.
**Proč:** design říká „pod ní záložky“ a „zarovnaný vlevo“; dvě linky nad sebou by lištu zbytečně
ztěžkly, centrovaný kontejner je blízko zakázanému marketingovému layoutu.
**Alternativy:** záložky jako MUI `Tabs` (role `tab` místo odkazů, test chce odkazy s `aria-current`).
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Detaily tématu, které design neurčuje
**Kdo:** fe-dev
**Rozhodnutí:**
- Všech 25 úrovní `shadows` je `none`, takže stín nemá ani dialog, nabídka nebo tooltip. Plovoucí
  plochy (dialog, nabídka, popover) místo stínu ohraničuje linka 1px `rule`.
- Ripple vypnutý; fokus klávesnicí je obrys 2px `signal` s odsazením 2px (tlačítka i odkazy).
- Popisek textového pole stojí nad polem (13px, 500, `ink`), žádný plovoucí popisek ani výřez
  v rámečku. Rámeček pole `rule`, při najetí `inkMuted`, při fokusu `signal`.
- Neaktivní plné tlačítko: výplň `rule`, text `inkMuted`. Hover primárního `#3A382F`.
- Hlavičky tabulek mají styl popisků (11px, velká písmena, 0.06em, `inkMuted`), sdílený jako
  `labelStyle` a typografická varianta `overline`.
- Typografie: `h2` 16px a `h3` 14px (váha 600), `body2` 13px pro tabulky, `caption` 12px `inkMuted`.
- Pozadí za dialogem `rgba(22, 21, 15, 0.32)`, teplé místo výchozí černé.
- Paleta MUI: `primary` = `ink`, `secondary` a `info` = `inkMuted`, `success` = `ok`,
  `warning` = `signal`, `background.paper` = `surface`.
- Barvy a písma exportuje `src/theme.ts` (`colors`, `fonts`), komponenty je berou odtud.
**Proč:** výchozí MUI (stíny, ripple, plovoucí popisky, šedé neaktivní prvky) patří do seznamu
Zakázáno; zbytek drží duch papír, inkoust, linky místo stínů.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Písma jen latin a latin-ext
**Kdo:** fe-dev
**Rozhodnutí:** místo importů `@fontsource/.../400.css` vlastní `frontend/src/fonts.css` s `@font-face`
jen pro subsety latin a latin-ext, jen woff2, váhy Sans 400/500/600 a Mono 400/500. Soubor je
vygenerovaný z CSS `@fontsource` včetně `unicode-range`, URL míří na `@fontsource/.../files/` (Vite je
vyřeší a přibalí). Sestavení obsahuje 10 souborů písma místo všech subsetů a woff.
**Proč:** soubory `@fontsource/.../latin-400.css` nemají `unicode-range`, dva takové importy by
prohlížeč stahoval vždy oba a pravidla by se překrývala.
**Alternativy:** importovat celé `400.css` (prohlížeč stáhne jen potřebné subsety, ale do `dist`
jdou všechny včetně cyrilice a řečtiny).
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Chování API klienta
**Kdo:** fe-dev
**Rozhodnutí:** při `401` klient zavolá `location.assign('/auth/login')` a vrátí promise, který se
nikdy nesplní (dotaz zůstane ve stavu načítání). Chyba bez `{ message }` dostane hlášku
`Požadavek selhal (HTTP n).` Hlavičku `X-Portal-Request: 1` nese i `POST /auth/logout`, i když ji
kontrakt vyžaduje jen na `/api/*`. Sdílené dotazy `useMe` a `useConfig` v `src/api/queries.ts`
se `staleTime: Infinity`.
**Proč:** stránka stejně odchází na přihlášení, chybová hláška by jen probliknula. Hlavička na logout
nic nestojí a chrání ho stejně jako ostatní měnící požadavky.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Prettier jen na zdrojácích, ne na testech
**Kdo:** fe-dev
**Rozhodnutí:** kořenovým Prettierem jsem naformátoval zdrojáky FE a testovací infrastrukturu
(`src/test/`), soubory `*.test.*` ne (testy se v implementaci nemění). `frontend/package.json`
a vygenerovaný `frontend/public/mockServiceWorker.js` Prettier také hlásí; druhý by měl jít do
kořenového `.prettierignore`, ten patří mimo `frontend/`.
**Stav:** čeká na potvrzení

## 2026-12-06 B01 Implementace konfigurace, /healthz a SQL migrace
**Kdo:** be-dev
**Rozhodnutí:**
- `loadConfig` sebere všechny chyby a vyhodí jednu se seznamem proměnných. Kromě povinných proměnných
  hlídá: celá nezáporná čísla (`PORT`, `SMTP_PORT`, `MAX_ARCHIVE_BYTES`, `AVAILABILITY_TIMEOUT_MS`),
  booleany jen `true`/`false`, `SESSION_SECRET` aspoň 32 znaků (podle `.env.example`), `SMTP_FROM`
  povinné jen s `SMTP_HOST` (Q-B01-2), `AUTH_DEV_LOGIN=true` s `NODE_ENV=production` odmítne (plán).
  Výchozí `PORT` 3000, `NODE_ENV` `development`, `SMTP_PORT` 465 při `SMTP_SECURE=true`, jinak 587,
  `AVAILABILITY_TIMEOUT_MS` 10000.
- Konfigurace se načte v globálním `ConfigModule` (token `APP_CONFIG`) při sestavení aplikace. Chyba
  tam shodí `NestFactory.create`, Nest ji zaloguje a proces skončí kódem 1. `main.ts` bere port z konfigurace.
- `GET /healthz` vrací `200 {"status":"ok"}` bez závislosti na DB a S3 (sonda liveness
  nemá kvůli výpadku DB restartovat pod). Kontrakt v `api.md` ho neuvádí, je mimo `/api`.
- Migrace `20261206180000_active_subdomain_and_append_only_history` je psaná ručně: částečný unikátní
  index `Prototype_subdomain_active_key` (`WHERE state = 'AKTIVNI'`) a trigger `FOR EACH STATEMENT`
  před `UPDATE` a `DELETE` nad `HistoryEntry` (zakáže i příkaz, který nezasáhne žádný řádek).
  Ověřeno `prisma migrate diff --from-migrations --to-schema`: Prisma 7.10 index ani trigger jako
  drift nehlásí, `migrate dev` je tedy nezahodí.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Výchozí multipart handlery MSW nečtou tělo, odeslaná data zachytí captureFormData()
**Kdo:** fe-dev (oprava po review F01, kolo 1)
**Rozhodnutí:** handlery `POST /api/prototypes` a `POST /api/prototypes/:id/versions` v `src/test/handlers.ts`
tělo nečtou a vrací pevný `DeployResult` z fixtures (dřív první z nich četl `subdomain` z `formData()`).
Odeslaná FormData se v testech ověřuje přes `captureFormData()` z `src/test/formData.ts`: spy na
`XMLHttpRequest.prototype.send` a na `fetch`, oba volají původní implementaci, takže MSW požadavek
dál obslouží (u XHR včetně událostí `upload.onprogress`). Vrací `sent` a `last()`. Spy uklidí
`restoreMocks` ve `vite.config.ts`. Test pomocníka (`src/test/formData.test.ts`) posílá soubor přes
XHR i přes `apiPost`.
**Proč:** ověřeno ve Vitest + jsdom: s jsdom `File` v těle `request.formData()` i `request.text()`
v handleru u `fetch` nikdy neskončí, u XHR `formData()` skončí chybou parseru undici. Bez čtení těla
projde `fetch` i XHR se souborem. F03 posílá přes XHR kvůli průběhu, F04 případně přes `fetch`,
pomocník pokryje obojí bez závislosti na tom, jak je klient napsaný.
**Alternativy:** podstrčit v setupu nativní `File`/`Blob` z Node, aby šlo tělo v handleru číst
(zasahuje do jsdom globálně, `input.files` a user-event pracují s jsdom `File`).
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Neexistující stránka a chyba vykreslení
**Kdo:** fe-dev (oprava po review F01, kolo 1)
**Rozhodnutí:** routa `*` uvnitř `AppLayout` ukáže nadpis „Stránka neexistuje“, větu s adresou v mono
a odkaz „Zpět na seznam prototypů“. Kořenová routa má `errorElement` = `AppLayout` s obsahem
„Stránku nelze zobrazit“, obecnou větou, textem výjimky v mono `inkMuted` a stejným odkazem.
`AppLayout` proto bere volitelné `children` místo `<Outlet />`. Text výjimky se ukazuje, protože jde
o interní nástroj a hlášení chyby je pak konkrétní. Když selže sama lišta, chybová stránka selže
znovu a React Router ukáže svou výchozí; lišta ale nic, co by mohlo vyhodit, nevolá.
`renderApp(path, ...extraPages)` v `src/test/render.tsx` umí přidat stránku do rozvržení (test chyby).
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Chybové stavy lišty
**Kdo:** fe-dev (oprava po review F01, kolo 1)
**Rozhodnutí:**
- Selhání odhlášení: v liště vlevo od „Odhlásit“ text v barvě `error` 13px s `role="alert"`:
  „Odhlášení se nezdařilo. “ + hláška. Stránka zůstává, tlačítko jde zmáčknout znovu.
- Hláška pro uživatele: `errorText(error)` v `src/api/client.ts` vrátí text z backendu (`ApiError`,
  bez `{ message }` „Požadavek selhal (HTTP n).“), u výpadku sítě „Server je nedostupný.“ Použijí ji
  i další obrazovky.
- `/api/me` nebo `/api/config` s chybou jinou než 401: na místě loginu „Uživatel nenačten“, na místě
  domény „Doména nenačtena“, barva `error` 13px, hláška z backendu v `title`. 401 dál přesměruje.
**Proč:** design chybové stavy lišty neurčuje; text na místě chybějícího údaje je nenápadný
a nerozbije výšku lišty.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Téma: Chip, Alert, LinearProgress, neaktivní plné tlačítko
**Kdo:** fe-dev (oprava po review F01, kolo 1)
**Rozhodnutí:**
- `MuiChip` (štítek `AKTUÁLNÍ`): výchozí `size="small"`, styl popisků (11px, velká písmena,
  prostrkání 0.06em, váha 500), zaoblení 2px, bez výplně, obrys 1px v barvě štítku. Text má barvu
  štítku, jen u `color="warning"` (= `signal`) je text `ink`, protože `signal` na papíře má kontrast
  asi 3,5:1. Pro `AKTUÁLNÍ` tedy `<Chip label="Aktuální" color="warning" />`.
- `MuiAlert`: bez ikony (`icon: false`), pozadí `surface`, obrys 1px `rule`, vlevo pruh 3px v barvě
  závažnosti (`error`, `success` = `ok`, `warning` = `signal`, `info` = `inkMuted`), text vždy `ink`,
  zaoblení 2px. `AlertTitle` 14px, váha 600.
- `MuiLinearProgress`: výška 2px, bez zaoblení, stopa `rule`, pruh `signal`.
- Neaktivní `contained` tlačítko: průhledné pozadí, obrys 1px `rule`, text `inkMuted` (kontrast na
  papíře asi 5:1). Výplň `rule` s textem `inkMuted` měla 3,8:1.
**Proč:** výchozí vzhled MUI (kulaté šedé štítky, pastelové hlášky s ikonami, 4px modrý průběh) patří
do seznamu Zakázáno a F03 a F04 tyto komponenty použijí. Pruh vlevo opakuje motiv aktuální verze.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Velikost: jednotka po zaokrouhlení
**Kdo:** fe-dev (oprava po review F01, kolo 1)
**Rozhodnutí:** `formatSize` přejde na vyšší jednotku, když hodnota zaokrouhlená na desetiny dosáhne
1024 (`1048570` -> „1 MB“, `1073741000` -> „1 GB“ místo „1024 kB“ a „1024 MB“).
**Stav:** čeká na potvrzení

## 2026-12-06 B01 Oprava po review 1: čekání na inicializaci, harness, konfigurace, integrita verzí
**Kdo:** be-dev
**Rozhodnutí:**
- `docker-compose.yml` má pomocnou službu `init-done` (`sleep infinity`), která závisí na `garage-init`
  a `keycloak-init` s podmínkou `service_completed_successfully`. Compose pak u `up --wait` čeká na
  jejich úspěšné dokončení místo hlášení „exited“ a vrací 0 až po obou; i prosté `up -d` se vrátí
  až po nich. Selhání initu = nenulový kód. Ověřeno od nuly (`down -v`), opakovaně a s initem
  vynuceně končícím kódem 3. Varianta `up -d && docker compose wait ...` zamítnuta: `wait` vrací
  kód kontejneru, který skončil poslední, chybu prvního initu by skryl. Kořenový npm skript tedy
  není potřeba.
- `createTestApp` po `listen` zapíše do konfigurace (`APP_CONFIG`) `availabilityCheckBaseUrl` = vlastní
  URL. Harness po každém testu obnoví `process.env` ze snímku pořízeného před testem (změny
  v `beforeAll` se neobnovují, jest dává každému souboru vlastní kopii prostředí).
- `RESERVED_SUBDOMAINS` a `ALLOWED_EXTENSIONS` se převádějí na malá písmena, přípony bez úvodní tečky.
- `configureApp` vypíná hlavičku `X-Powered-By`; aplikace je typovaná jako `NestExpressApplication`.
- Migrace `20261206190000_current_version_integrity`: `CHECK ("number" >= 1)` na `Version` a trigger
  `Prototype_current_version_own`, který odmítne `currentVersionId` ukazující na verzi jiného
  prototypu. Složený FK `(id, currentVersionId) -> Version(prototypeId, id)` zkoušen a zamítnut:
  s `id` jako součástí relace Prisma klient prototyp nevytvoří (`prototype.create` bez `id` skončil
  porušením NOT NULL, výchozí UUID se neuplatní) a schéma navíc vyžaduje `@@unique([id, currentVersionId])`. Prostý FK se
  `SET NULL` zůstává. `prisma migrate diff` mezi migrovanou DB a schématem je prázdný.
**Stav:** čeká na potvrzení

## 2026-12-06 F01 Průběh nahrávání v testech a s MSW
**Kdo:** hlavní agent podle review F01 kolo 2
**Rozhodnutí:** upřesnění záznamu o multipart handlerech: MSW pustí události `upload.onprogress`
až po odpovědi handleru a všechny naráz (Vitest + jsdom), v prohlížeči s `VITE_MSW=true` žádné.
F03 testuje stav „Probíhá nasazení“ se zdrženou odpovědí; posun linky podle bajtů se ověřuje jen
proti skutečnému backendu (review, QE), ne v komponentových testech.
**Proč:** omezení @mswjs/interceptors, vlastní podvrh XHR by testoval sám sebe.
**Stav:** čeká na potvrzení

## 2026-12-06 F02 Seznam prototypů: podoba, kterou testy vyžadují
**Kdo:** fe-dev
**Rozhodnutí:**
- Sloupce `Subdoména`, `Aktuální verze`, `Nahrál`, `Nahráno`, všechny buňky obyčejné `td`.
  Subdoména, `v2`, login a čas v IBM Plex Mono.
- Odkaz na prototyp má přístupné jméno jen subdoménu, šipka `↗` je vedle v samostatném prvku
  s `aria-hidden`. `target="_blank"`, `rel` s `noopener`.
- Řádek vede na `/prototypy/:id` kliknutím i klávesou Enter (řádek má `tabIndex`). Klik nebo Enter
  na odkazu prototypu detail neotevře.
- „Nový prototyp“ je odkaz (role `link`) na `/prototypy/novy` vzhledu tlačítka, na stránce vždy
  právě jeden, vedle nadpisu. Prázdný stav je jen věta „Zatím není nasazený žádný prototyp.“
  a tabulka se nevykreslí; akcí je ten jeden odkaz.
- Prototyp s `currentVersion: null` (kontrakt to připouští) má ve sloupci verze `bez verze`,
  kdo a kdy prázdné.
- Načítání: prvek `role="status"` s textem „Načítání…“. Chyba API: `role="alert"` s textem
  „Seznam prototypů se nepodařilo načíst. “ + `errorText()`, stejně jako u chyby odhlášení.
- FE seznam nefiltruje ani neřadí, ukazuje položky v pořadí z API (řadí backend).
- Testy ověřují navigaci přes `router.state.location.pathname`, ne přes nadpis cílové stránky,
  aby se nerozbily, až F04 změní nadpis detailu.
**Proč:** ticket a design určují obsah, ne texty a přístupnost. Navigace odkazem jde otevřít
do nového panelu; řádek s Enterem je dostupný z klávesnice bez dalšího sloupce s odkazem.
**Alternativy:** odkaz „Detail“ v posledním sloupci (víc šumu v husté tabulce); druhé tlačítko
v prázdném stavu (dvě stejné akce na prázdné stránce).
**Stav:** čeká na potvrzení

## 2026-12-06 F02 Seznam prototypů: podoba, kterou design neurčuje
**Kdo:** fe-dev
**Rozhodnutí:**
- „Nový prototyp“ je plné tlačítko (`ink`) hned vpravo od nadpisu, ne na pravém okraji stránky.
  `PageTitle` k tomu dostal volitelný `action`, použije ho i detail (F04).
- Sloupec subdomény bere zbytek šířky, ostatní sloupce jsou široké podle obsahu a nezalamují se
  (ani popisky v hlavičce). Subdoména v mono s váhou 500, šipka `↗` je uvnitř odkazu jako
  `inline-block` v `inkMuted`, aby ji podtržení při najetí nepodtrhlo a dala se kliknout.
- „bez verze“ je v IBM Plex Sans a `inkMuted`, není to údaj, ale jeho absence.
- Řádek má kurzor ruky a fokus klávesnicí jako obrys 2px `signal` dovnitř řádku (`outlineOffset: -2`).
- Načítání je věta „Načítání…“ v `inkMuted`, bez spinneru a kostry tabulky. Chyba API je `Alert`
  `severity="error"` z tématu (linka `error` vlevo). Prázdný stav je věta v `ink` bez rámečku.
- Testy F02 byly v pořádku, žádný jsem neměnil.
**Proč:** design říká „jedna věcná věta a akce, nic víc“ a „linky místo stínů“; spinner ani skeleton
tabulky u seznamu načteného za zlomek sekundy nic nepřidají.
**Stav:** čeká na potvrzení

## 2026-12-06 B02 Servírování sestaveného FE backendem
**Kdo:** be-dev (testy B02, rozsah upřesnil hlavní agent)
**Rozhodnutí:** sestavený FE servíruje backend v B02, D01 jen nastaví cestu.
- Proměnná `FRONTEND_DIST_DIR` (adresář s výstupem `vite build`), nepovinná. Prázdná = FE se
  neservíruje, chráněné cesty pak i se session vrací 404 (lokální vývoj FE jede přes Vite).
- Jen na `PORTAL_HOST`. `/assets/*` ze složky bez session, chybějící soubor `404` bez náhradního
  `index.html`. Jiná `GET` cesta mimo `/api`, `/auth`, `/assets`, `/healthz` je SPA: bez session
  `302 /auth/login`, se session `index.html` (i pro neznámé cesty, chybovou stránku ukáže FE).
- `index.html` s `Cache-Control: no-cache`, jinak by prohlížeč po nasazení držel odkazy na staré assety.
- Nic mimo adresář se nevydá ani přes `%2e%2e` (test `portal-protection.int-spec.ts`).
**Proč:** plán chce jeden image, FE potřebuje stejný host kvůli cookie `__Host-` bez `Domain`.
**Stav:** čeká na potvrzení

## 2026-12-06 B02 HTTPS, redirect_uri a cookie podle požadavku
**Kdo:** be-dev
**Rozhodnutí:** aplikace věří `X-Forwarded-Proto` (běží jen za Gateway, TLS končí tam). Na HTTPS
nastaví `__Host-portal_session` se `Secure` a čte jen ji, na HTTP `portal_session`. `redirect_uri`
je `<proto>://<Host>/auth/callback`, `post_logout_redirect_uri` v `logoutUrl` je `<proto>://<Host>/`,
Host včetně portu (lokálně `portal.proto.localhost:3000`, jak je registrováno v Keycloaku). Portál
se pozná podle Host bez portu.
**Proč:** jedna konfigurace pro lokální HTTP i produkční HTTPS bez další proměnné; Keycloak
redirect URI stejně ověřuje proti registrovanému seznamu.
**Alternativy:** proměnná `PORTAL_URL` s veřejnou adresou portálu.
**Stav:** čeká na potvrzení

## 2026-12-06 B02 Podrobnosti přihlášení a ochrany, které testy vyžadují
**Kdo:** be-dev
**Rozhodnutí:**
- Krátká cookie z `/auth/login` (state, nonce, verifier): `HttpOnly`, `SameSite=Lax` (se `Strict` by ji
  prohlížeč při návratu z Keycloaku neposlal), bez `Domain`, `Max-Age` nejvýš 15 minut. Callback bez
  ní nebo s jiným `state` session nevytvoří.
- Session cookie je JWE v kompaktním tvaru (5 částí), platnost 8 h od přihlášení ověřuje server
  (ne jen `Max-Age`). Test prošlé cookie posune v procesu testu jen `Date` (jest fake timers).
- `/api/*` bez session vrací `401 {"message":"Nepřihlášen"}` i pro neexistující cesty; se session
  je neznámá cesta `404` v JSON.
- `X-Portal-Request` musí mít přesně hodnotu `1` u všech metod kromě `GET`, `HEAD`, `OPTIONS`
  (tedy i `PUT` a `PATCH`, ne jen `POST` a `DELETE` z `api.md`), jinak `403`.
- Na hostu prototypu `/api/*`, `/auth/*` ani FE neexistují (`404`), přihlášení se tam neřeší vůbec.
- `logoutUrl` = `end_session_endpoint` z discovery s `client_id` a `post_logout_redirect_uri`
  (Keycloak bez `id_token_hint` jinak odpoví 400). Vrací se i u session z dev-loginu.
- `/auth/dev-login` přesměruje relativně na `/` (navazuje na Q-F01-2).
- Harness: `t.portal()` (agent s `Host: PORTAL_HOST`), `t.loginAs(user)` přes dev-login, `testUsers`
  shodní s účty lokálního Keycloaku, `createFrontendDist()`, `keycloakLogin()` (projde přihlašovací
  formulář Keycloaku jako prohlížeč), `startApp()` přesunutý z `config.int-spec.ts` do `harness/process.ts`.
- Bod 1 testy pokrývají celou výměnu kódu proti Keycloaku z compose (účet `jnovak`), ne jen přesměrování.
**Stav:** čeká na potvrzení
