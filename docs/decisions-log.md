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

## 2026-12-06 F03 Rozhraní komponenty Průběh a výsledek nasazení (použije F04)
**Kdo:** fe-dev
**Rozhodnutí:** `DeployProgress` v `frontend/src/deploy/DeployProgress.tsx`:
```ts
interface DeployProgressProps {
  result?: DeployResult;                        // dokud chybí, nasazení probíhá
  upload?: { loaded: number; total: number };   // bajty archivu, bez nich neurčitá linka
}
```
- Kořen je `section` s `aria-label="Průběh a výsledek nasazení"` (role `region`).
- Bez `result`: text „Probíhá nasazení“, `LinearProgress` (role `progressbar`, určitý podle `upload`,
  jinak neurčitý) a čas od připojení komponenty ve tvaru `m:ss` (`0:03`, `1:05`). Čas měří
  komponenta sama, volající ji připojí v okamžiku odeslání (nový pokus = nový `key`).
- S `result`: nadpis `h2` jednou větou. `USPECH`: `NOVY_PROTOTYP` „Nasazeno“, `NOVA_VERZE`
  „Nasazeno, verze N“, `NAVRAT_VERZE` „Aktuální je verze N“ (N = `versionNumber`). `NEUSPECH`:
  `NOVY_PROTOTYP` a `NOVA_VERZE` „Nasazení se nezdařilo“, `NAVRAT_VERZE` „Návrat na verzi N se
  nezdařil“, `SMAZANI` „Smazání se nezdařilo“, pod nadpisem `error` tak, jak přišel. `SMAZANI` s
  `USPECH` F04 nezobrazuje (přejde na seznam), komponenta pro ni napíše „Prototyp smazán“.
- Odkaz na prototyp, kdykoli je `url` vyplněná (i u neúspěšné nové verze, stará verze běží):
  text adresy v mono, `target="_blank"`, `rel="noopener noreferrer"`.
- Každé varování z `warnings` jako `Alert severity="warning"`, i u `USPECH`.
- Log kroků: `ol` s `aria-label="Kroky nasazení"`, položka = číslo `01`, název kroku, stav `ok`
  (barva `ok`) nebo `chyba` (barva `error`), pod ním `detail`. Vše v IBM Plex Mono, pořadí z odpovědi.
- Odkaz „Detail prototypu“ není součást komponenty, přidává ho stránka (F04 na detailu nepotřebuje).
**Proč:** jedna komponenta pro všechny akce, stav odvozený z jediné hodnoty `result` místo
příznaků. Věty podle UC-01 a UC-02 krok 8 a ticketu F04.
**Alternativy:** prop `startedAt` místo měření od připojení (volající by musel držet čas); text
„Probíhá nasazení“ podle akce (F04 ho může přidat volitelným propem, až ho bude potřebovat u smazání).
**Stav:** čeká na potvrzení

## 2026-12-06 F03 Formuláře nahrání: podoba, kterou testy vyžadují
**Kdo:** fe-dev
**Rozhodnutí:**
- Pole: textové pole „Subdoména“ s příponou `.<domain>` z `/api/config` v mono (jen nový prototyp),
  vstup souboru s přístupným jménem „Archiv“ a `accept` s `.zip`, zóna s textem „Přetáhněte .zip
  nebo vyberte soubor“ (přetažení i dialog), po výběru název a velikost (`formatSize`) v mono.
  „Popis změny“ víceřádkový s počítadlem `n / 500` a tvrdým limitem `maxDescriptionLength`
  (delší vložený text se ořízne). Tlačítko „Nasadit“.
- „Nasadit“ je neaktivní bez archivu a u nového prototypu i bez subdomény, a po dobu požadavku.
- FE subdoménu nekontroluje ani neupravuje (`Demo_Klient` jde na backend, chyby vrátí kontrola
  najednou). Prázdný popis se neposílá, `simulate` jen při jiné volbě než „Žádná“.
- Stránka nové verze subdoménu jen zobrazí (`demo-klient.<domain>`), načte ji z
  `GET /api/prototypes/:id`; `404` ukáže `Alert` s hláškou z backendu a žádný formulář.
- Odeslání přes `XMLHttpRequest` s `X-Portal-Request: 1`. Při odeslání se pod formulářem připojí
  `DeployProgress`. `401` přesměruje na `/auth/login` jako API klient, výpadek spojení ukáže
  „Server je nedostupný.“ (stejně jako `errorText`).
- `200 USPECH`: formulář zmizí (aby nešel odeslat znovu), zůstane výsledek a odkaz „Detail
  prototypu“ na `/prototypy/<prototypeId>`. `200 NEUSPECH`: výsledek pod formulářem, formulář zůstane
  vyplněný včetně souboru k novému pokusu, odkaz na detail jen u úspěchu.
- `422`: průběh zmizí, nad seznamem počet (`plural`, „Kontrola neprošla: 4 chyby“), seznam
  `aria-label="Chyby kontroly"`, v položce kód pravidla v mono rámečku, soubor v mono (je-li),
  hláška. Subdoména a popis zůstanou, výběr souboru se vyprázdní včetně `input.value` (FR-07).
  Chyby zmizí při dalším odeslání.
- `503` a `400`: `Alert` s hláškou z odpovědi, formulář zůstane vyplněný včetně souboru (soubor
  za chybou nemůže, nový výběr by byl zbytečný).
- Simulace: při `demoFaults` skupina přepínačů „Simulace chyby“ (role `radiogroup`) s volbami
  „Žádná“ (výchozí), „Nedostupnost“, „Chyba zápisu“, vizuálně oddělená jako ladicí. „Chyba mazání“
  u nahrání nemá smysl, nabízí ji až F04.
- Sdílené pomocníky testů: `src/test/uploadForm.ts` (dotazy na formulář, `configWith`,
  `preventExternalNavigation`), `src/test/deferred.ts` (handler drží odpověď), `zipFile()` a výsledek
  `newVersionHistoryFailed` (varování SVC-08) ve `fixtures.ts`.
**Proč:** ticket a design určují obsah, ne texty, přístupnost a chování po výsledku. Skrytí formuláře
po úspěchu brání druhému odeslání, které by u nového prototypu skončilo chybou S3.
**Alternativy:** formulář po úspěchu nechat a vyprázdnit (svádí k opakovanému nasazení); kontrola
S1 už ve FE (zdvojení pravidla, backend stejně vrací všechny chyby najednou).
**Stav:** čeká na potvrzení

## 2026-12-06 B02 Implementace přihlášení a ochrany portálu
**Kdo:** be-dev
**Rozhodnutí:**
- Rozlišení podle Host: `resolveSite()` v `backend/src/site/site.ts` (Host bez portu, malá písmena)
  vrací `portal`, `prototype` (přesně jeden label před `.<PROTOTYPE_DOMAIN>`) nebo `unknown`.
  `SiteMiddleware` je první krok každého požadavku, registruje ho `configureApp` přes `app.use`
  před inicializací kontrolerů. `/healthz` odpoví na každém hostu (test B01), portál jde do
  `PortalGate`, ostatní hosty `404` a na kontrolery portálu nikdy nedojdou. B04 napojí obsluhu
  prototypů do větve pro `prototype` v `SiteMiddleware`. Prototyp tím nemůže mít soubor `/healthz`.
- Middleware přes `MiddlewareConsumer` zamítnut: Nest ho připojí přes `app.use(cesta, ...)`
  a Express pak z `req.path` ubere připojenou část.
- `PortalGate` povoluje bez session jen `/auth/*` a `/assets/*`, vše ostatní ji vyžaduje (výchozí
  zákaz). Bez session `/api/*` a jiné než `GET`/`HEAD` dostanou `401 {"message":"Nepřihlášen"}`,
  `GET`/`HEAD` mimo `/api` `302 /auth/login`. Prefixy se porovnávají malými písmeny, router Expressu
  totiž cesty porovnává bez ohledu na velikost a `POST /API/prototypes` by jinak kontrolu obešel.
- `X-Portal-Request: 1` se vyžaduje u všech měnících požadavků na hostu portálu, tedy i u
  `POST /auth/logout` (rozšíření `api.md`). Jinak by prototyp na sesterské subdoméně mohl uživatele
  odhlásit obyčejným formulářem. FE hlavičku u všech ne-GET požadavků posílá.
- Session i krátká cookie přihlášení jsou JWE (`dir`, `A256GCM`), klíč je SHA-256 ze `SESSION_SECRET`,
  `aud` nese účel (`session`, `login`), aby cookie přihlášení neprošla jako session. Cookie přihlášení
  `portal_login` (na HTTPS `__Host-portal_login`) platí 10 minut a callback ji smaže vždy.
- Discovery OIDC proběhne líně při prvním přihlášení a po chybě se zkusí znovu, aplikace tak
  nastartuje a odpovídá na `/healthz` i při výpadku Keycloaku. Nedostupný IdP: `/auth/login` vrátí
  `503`, odhlášení `logoutUrl: null`. `allowInsecureRequests` jen pro issuer na `http:`. Scope
  `openid profile email`.
- Neúspěšný callback (chybí cookie přihlášení, jiný `state`, chyba nebo zrušení u IdP) vrací `400`
  s krátkou českou stránkou a odkazem na `/auth/login`. Ne přesměrování, se živou SSO session
  Keycloaku by vznikla smyčka.
- ID token bez `preferred_username` přihlášení odmítne, chybějící `name` nahradí login, chybějící
  `email` prázdný řetězec (Q-B02-4). Stejně dev-login, ten bez `login` vrací `400`.
- `FRONTEND_DIST_DIR` se převede na absolutní cestu, start selže, když v adresáři chybí `index.html`.
  Assety mají `Cache-Control: public, max-age=31536000, immutable` (názvy z `vite build` nesou hash).
  Soubory z kořene výstupu (`mockServiceWorker.js`) se neservírují, cesta mimo `/assets` je SPA.
**Proč:** zadání určuje chování, ne tyto podrobnosti; výchozí zákaz a hlavička u odhlášení snižují
riziko od cizího HTML na sesterských subdoménách (plán, Bezpečnost).
**Alternativy:** hlavička jen na `/api/*` přesně podle `api.md`; discovery při startu (výpadek IdP
by shodil start podu).
**Stav:** čeká na potvrzení

## 2026-12-06 B03 Knihovna pro čtení ZIPu: yauzl
**Kdo:** be-dev
**Rozhodnutí:** `yauzl` 3.4.0 (vydán 2026-06, jediná závislost `pend`) a `@types/yauzl` 3.4.0.
Testy B03 ho nepotřebují, nainstaluje ho implementace (`package.json` je teď součástí diffu B02).
Otevírat s `lazyEntries: true`, `decodeStrings: false` a jméno dekódovat přes
`yauzl.getFileNameLowLevel(flags, fileNameRaw, extraFields, false)`. S výchozím `decodeStrings: true`
yauzl sám odmítne první `..` nebo absolutní cestu chybou celého archivu: nevrátily by se všechny
chyby najednou ani jméno souboru pro K6. `strictFileNames: false` zároveň převede `\` na `/`.
**Proč:** čte náhodným přístupem přes deskriptor jen centrální adresář, K1-K6 tak nečtou data
souborů ani u 1 GB. Pro B07 umí proudově číst jednotlivé položky (`openReadStream`) s kontrolou
skutečné velikosti proti deklarované (`validateEntrySizes`), podporuje ZIP64. Ověřeno na fixturách
testů (`buildZip`, `withDeclaredSize`): `../`, `/`, `\`, symlink, diakritika, useknutý archiv
i poškozený centrální adresář se čtou nebo hlásí podle očekávání.
**Alternativy:** `adm-zip` (načte celý archiv do paměti), `unzipper` (čte proudově lokální hlavičky,
nespolehlivé s data descriptorem), `node-stream-zip` (méně kontrol), `fflate` (v paměti, zůstává jen
pro sestavení ZIPů v testech).
**Stav:** čeká na potvrzení

## 2026-12-06 B03 Pravidla kontroly, která zadání neurčuje
**Kdo:** be-dev
**Rozhodnutí:**
- **Velikost písmen u `index.html`:** K3 chce v kořeni přesně `index.html`. `Index.html`,
  `INDEX.HTML` i `index.htm` neprojdou. Obsluha prototypů (FR-09) vrací pro `/` klíč `index.html`
  a klíče S3 rozlišují velikost písmen, jinak by kontrola prošla a test dostupnosti selhal.
- **Zpětná lomítka:** `\` v cestě je oddělovač (starší nástroje na Windows), převede se na `/` před
  všemi pravidly a chyby hlásí cestu s `/`. B07 ukládá pod stejně převedené klíče. Jinak by
  `..\x.html` obešel K6 a `node_modules\x.js` K5.
- **Pořadí chyb:** archiv podle pravidla K1-K6, v rámci pravidla podle cesty (porovnání po kódových
  jednotkách), nezávisle na pořadí položek v archivu. Subdoména S1-S3. B07 spojí chyby subdomény
  před chyby archivu (pořadí polí formuláře). AK-07 vyjmenovává chyby jinak, pořadí ale neurčuje.
- K1 a K2 vyhodnotí K1 první: když neprojde, nevyhodnotí se ani K2 podle velikosti souboru. K2 se
  hlásí nejvýš jednou, `file: null`, limit včetně („nejvýš“). Velikost archivu je velikost souboru,
  rozbalený obsah je součet deklarovaných `uncompressedSize` všech položek. Ostatní pravidla se
  vyhodnotí i při K2, centrální adresář se čte levně.
- K3 `file: null`. K4: přípona je část posledního segmentu za poslední tečkou, `.htaccess` má
  příponu `htaccess`, `soubor.` prázdnou. Bez přípony stejná hláška jako u nepovolené přípony.
- K5: vzory bez ohledu na velikost písmen. Souborové vzory (`.env*`, `*.pem`, `*.key`, `*.p12`,
  `*.pfx`, `id_rsa*`) se porovnávají se jménem souboru, `.git/` a `node_modules/` s každým segmentem
  adresáře včetně samostatného záznamu adresáře. Složka se hlásí celou cestou se `/` na konci
  a hláškou „Archiv obsahuje zakázanou složku `<cesta>`.“, soubor „Archiv obsahuje zakázaný soubor
  `<cesta>`.“. Položky uvnitř zakázané složky už K4 ani K5 nekontrolují (jedna chyba za složku,
  `.git/` jinak dá desítky K4), K6 ano. Zakázaná složka uvnitř zakázané se nehlásí.
- K6: segment `..`, cesta začínající `/` (po převodu lomítek), symbolický odkaz = hostitel Unix
  (`versionMadeBy >> 8 == 3`) a `S_IFLNK` v horních 16 bitech external attributes. Jedna chyba na
  položku. Hláška u cesty „Neplatná cesta `<cesta>`.“, u odkazu doporučeně „Soubor `<cesta>` je
  symbolický odkaz.“ (test ji neurčuje).
- K2 hláška uvádí nastavený limit ve stejných jednotkách jako FE, s výchozím limitem přesně text
  zadání. Test hlášku ověřuje jen pro výchozí limit.
- S1: subdoména se neořezává ani nepřevádí na malá písmena (`Demo_Klient` musí neprojít), hlásí se
  jedna chyba S1. Když S1 neprojde, S2 a S3 se nevyhodnotí (nemají smysl, ušetří dotaz do DB).
  S2: seznam z `RESERVED_SUBDOMAINS` a navíc jméno, pro které `<sub>.<PROTOTYPE_DOMAIN>` je
  `PORTAL_HOST` (bez ohledu na velikost písmen). Portál mimo doménu prototypů nic neblokuje.
  S3: jen prototyp ve stavu `AKTIVNI`. Chyba čtení DB vyhodí
  `ServiceUnavailableException({ message: 'Kontrolu nelze dokončit, zkuste to znovu.' })`,
  Nest z ní udělá `503` s tělem přesně podle `api.md`.
- Rozhraní pro testy a B07: `new ArchiveChecker(config: AppConfig)`, `check(path): Promise<CheckError[]>`,
  `new SubdomainChecker(config: AppConfig, prisma: PrismaClient)`, `check(subdomain)`. Vše
  v `src/checks/`. Pro DI `@Inject(APP_CONFIG)` a token `PrismaClient` (implementace nebo B07 dodá
  provider, např. `PrismaService extends PrismaClient` přes `useExisting`). Nedostupnou DB test
  simuluje skutečným klientem na port 1, nemockuje.
- Harness: `test/harness/zip-declared-size.ts` (`withDeclaredSize`) přepíše deklarovanou velikost
  položky, AK-09 b se tak ověří i s výchozím limitem 1 GB a 1,5 GB bez generování gigabajtů. Importuje
  se přímo, `harness/index.ts` (diff B02) se nemění. AK-09 a s malým limitem: mnoho položek s dlouhými
  jmény, soubor je větší než limit, obsah ne.
**Proč:** zadání tyto podrobnosti neurčuje, ticket B03 chce rozhodnout velikost písmen, lomítka
a pořadí.
**Stav:** čeká na potvrzení

## 2026-12-06 F03 Implementace formulářů nahrání a průběhu nasazení
**Kdo:** fe-dev
**Rozhodnutí:**
- Odeslání: `apiUpload(path, form, onProgress)` v `src/api/client.ts` vedle `apiPost`, sdílí s ním
  hlavičku, `401` (přesměrování, promise se nesplní) i `ApiError`. Chyba spojení XHR je `TypeError`,
  `errorText()` z ní udělá „Server je nedostupný.“ Archiv jde ve FormData poslední, za textovými
  poli. Popis se posílá oříznutý o mezery na krajích, prázdný vůbec ne.
- `usePrototype(id)` v `src/api/queries.ts` s klíčem `['prototypes', id]`; úspěšná odpověď (200,
  i `NEUSPECH`) zneplatní `['prototypes']`, tedy seznam i detail najednou. F04 ho může převzít.
- Sdílený `UploadForm` (`src/deploy/`) pro obě stránky: sloupec široký 640px zarovnaný vlevo,
  průběh, chyby kontroly a hláška vždy pod tlačítkem na stejném místě. Pole jsou během požadavku
  neaktivní. Dokud se nenačte `/api/config`, ukáže „Načítání…“, při chybě `Alert`.
- Pole subdomény: jedno `OutlinedInput`, text vstupu v mono zarovnaný doprava, aby se zadaná
  subdoména napojila na příponu `.<domain>` (mono `inkMuted`, uvnitř stejného rámečku). Nová verze
  ukazuje „Subdoména“ jako prostý text s hostem z `url` prototypu v mono, bez rámečku pole.
- Výběr archivu: čárkovaný okraj `inkMuted` na `surface`, při přetažení okraj `signal`, fokus
  klávesnicí obrys `signal` (vstup je vizuálně skrytý, celá plocha je `label`). Vpravo malým písmem
  „nejvýš 1 GB“ z `maxArchiveBytes`, po výběru „jiný soubor přetáhněte nebo klikněte“. FE typ ani
  velikost nekontroluje, větší archiv vrátí backend jako K2 spolu s ostatními chybami (AK-09).
- Počítadlo popisu `n / 500` v mono `inkMuted` vpravo pod polem.
- Chyby kontroly: plocha `surface` s linkou 1px `rule` a horní linkou 2px `error`, nadpis „Kontrola
  neprošla: 4 chyby“ v `error`, řádky v mřížce kód | soubor | hláška oddělené linkou `rule`. Kód
  v mono rámečku 1px `error`, text `error`. Bez souboru zůstane buňka prázdná.
- Simulace: `SimulateChoice` (volby předává volající, F04 přidá „Chyba mazání“) na `paper` uvnitř
  rámečku 1px `rule`, tedy jinak než bílá pole formuláře, s popiskem „Simulace chyby“ ve stylu
  sekce a poznámkou „ladění, zapnuto přes DEMO_FAULTS“. Přepínače v řádku.
- `DeployProgress`: plocha `surface` s rámečkem `rule`, místo horní linky 2px pruh: během nasazení
  `LinearProgress` (`signal`), po dokončení plná linka v barvě výsledku (`ok` / `error`). Nahoře
  popisek „Nasazení“ / „Výsledek nasazení“ a vpravo čas `m:ss` v mono, po dokončení zůstane
  celková doba. Během odesílání pod nadpisem mono „odesláno 1,3 MB z 2,9 MB“, po odeslání posledního
  bajtu „odesláno 2,9 MB, čeká se na výsledek“ a linka přejde na neurčitou (backend ještě kontroluje,
  ukládá a testuje dostupnost). Nadpis výsledku v barvě `ok` / `error`. Log kroků: mřížka číslo
  (`inkMuted`) | stav (`ok` / `chyba`, váha 500) | název, detail 12px `inkMuted` pod názvem, řádky
  oddělené linkou `rule`.
- Odkaz na prototyp (mono, `↗` mimo přístupné jméno, nový panel) je sdílený `ExternalLink`
  v `src/layout/`, seznam prototypů (F02) ho používá taky. Text odkazu je host bez `https://`.
- Téma: víceřádkové pole nemá vlastní odsazení kořene (sčítalo se s odsazením textarey), `MuiRadio`
  bez šedého kruhu při najetí, `inkMuted` / `ink` po zaškrtnutí, `size="small"`.
- Testy F03 jsem neměnil. Posun linky podle bajtů ověřen mimo testy: Vite bez MSW proti pomocnému
  serveru ve scratch adresáři a zpomalenému uploadu v Chromiu (CDP), `aria-valuenow` rostl, po
  odeslání neurčitá linka, pak výsledek.
**Proč:** design určuje prvky, ne jejich rozložení a stavy; linka nahoře spojuje průběh s výsledkem
na jednom místě, barevná plocha ani stín nejsou potřeba.
**Alternativy:** výsledek vedle formuláře ve dvou sloupcích (na 1024px by log kroků zalamoval);
kontrola velikosti archivu ve FE (zdvojení K2 a skrytí ostatních chyb).
**Stav:** čeká na potvrzení

## 2026-12-06 B02a V produkci vždy HTTPS bez ohledu na X-Forwarded-Proto
**Kdo:** be-dev (doladění B02 po review)
**Rozhodnutí:** mění záznam „B02 HTTPS, redirect_uri a cookie podle požadavku“. Se `NODE_ENV=production`
je každý požadavek HTTPS: `__Host-portal_session` a `__Host-portal_login` se `Secure`, `redirect_uri`
i `post_logout_redirect_uri` s `https`, ať `X-Forwarded-Proto` říká cokoli. Mimo produkci rozhoduje
hlavička jako dosud (lokální HTTP, testy HTTPS přes hlavičku). Rozhoduje `requestOrigin(req, config)`
v `backend/src/auth/request.ts`.
**Proč:** TLS v produkci končí na NPM a Envoy Gateway může `X-Forwarded-Proto` přepsat na `http`
(odpověď na Q-B02-3). Portál se v produkci po HTTP nikdy neobsluhuje, takže žádná proměnná navíc.
**Alternativy:** proměnná `PORTAL_URL`; důvěřovat `X-Forwarded-Proto` a nastavit Gateway (závisí
na infrastruktuře, na kterou se nesahá).
**Stav:** čeká na potvrzení

## 2026-12-06 B02a Callback: rozpracovaná přihlášení z více záložek a návrat se session
**Kdo:** be-dev (doladění B02 po review)
**Rozhodnutí:** mění body o cookie přihlášení a neúspěšném callbacku v záznamech „B02 Podrobnosti
přihlášení a ochrany, které testy vyžadují“ a „B02 Implementace přihlášení a ochrany portálu“.
- Cookie přihlášení (`portal_login`, na HTTPS `__Host-portal_login`) nese seznam nejvýš 3 posledních
  rozpracovaných přihlášení (`state`, `nonce`, `verifier`), nejnovější první. `/auth/login` přidá nové
  a cookie obnoví na 10 minut. Callback z něj vezme jen přihlášení se svým `state`; zbylá zapíše zpět,
  když nezbude žádné, cookie smaže. Druhá záložka tak první nepřepíše.
- Callback, který selže (žádné přihlášení s daným `state`, chyba výměny kódu, zrušení u IdP), přesměruje
  `302 /`, když požadavek nese platnou session (tlačítko Zpět, druhá záložka po přihlášení v první).
  Bez session vrací `400` jako dosud. Podařený callback vždy zapíše novou session (druhá záložka
  přihlášená jako jiný uživatel přepne uživatele).
**Proč:** chyba po už dokončeném přihlášení uživatele jen mate. Jedna cookie se seznamem místo cookie
pojmenované podle `state`: počet cookie neroste s každým otevřením `/auth/login` (hlavička Cookie nad
16 kB by Node odmítl `431`).
**Alternativy:** cookie `portal_login_<state>` pro každé přihlášení (jednodušší čtení, ale neomezený
počet cookie po dobu 10 minut).
**Stav:** čeká na potvrzení

## 2026-12-06 B02a Odhlášení s id_token_hint
**Kdo:** be-dev (doladění B02 po review)
**Rozhodnutí:** mění bod o `logoutUrl` v záznamu „B02 Podrobnosti přihlášení a ochrany, které testy
vyžadují“. Session po přihlášení přes OIDC nese i ID token (v JWE, ven se nedostane), `logoutUrl`
pak obsahuje `id_token_hint` vedle `client_id` a `post_logout_redirect_uri` a Keycloak odhlásí bez
potvrzovací stránky a přesměruje rovnou na portál (test proti lokálnímu Keycloaku). Lokálně má ID token
1137 znaků a session cookie 1771 znaků. Delší ID token než 2000 znaků se do session neuloží (cookie by
se blížila limitu 4 kB prohlížeče) a odhlášení pak proběhne jako dosud s potvrzovací stránkou. Session
z dev-loginu ID token nemá, `logoutUrl` je beze změny.
**Proč:** potvrzovací stránka Keycloaku po kliknutí na „Odhlásit“ je zbytečný krok navíc.
**Alternativy:** ukládat ID token na serveru (stav, který aplikace jinak nemá).
**Stav:** čeká na potvrzení

## 2026-12-06 B02a Drobnosti z review
**Kdo:** be-dev (doladění B02 po review)
**Rozhodnutí:**
- `GET /assets/` a jiná cesta do `/assets/` bez souboru vrací `404` (dřív `500` z `res.sendFile('')`).
- Nové testy: `POST /auth/logout` bez `X-Portal-Request` je `403` a session nesmaže; callback smaže
  cookie přihlášení (i po zrušení u IdP); start selže, když `FRONTEND_DIST_DIR` neobsahuje `index.html`.
**Stav:** čeká na potvrzení

## 2026-12-06 B02a Vlastní databáze a bucket pro každý běh integračních testů
**Kdo:** be-dev (doladění B02 po review)
**Rozhodnutí:** mění bod „Testovací databáze `prototypy_test`“ ze záznamů B01.
- `test/harness/env.ts` vygeneruje id běhu `<sekundy base36>-<náhodné>` do `PORTAL_TEST_RUN`
  (globalSetup ho vytvoří, workery Jestu ho zdědí). `testEnv` z něj skládá `DATABASE_URL`
  (`prototypy_test_<id>`) a `S3_BUCKET` (`prototypes-test-<id>`). `testPrisma` a `testS3` berou
  hodnoty z `testEnv`, ne z `process.env`, test měnící `process.env` je tak nepřesměruje.
- globalSetup (`test/harness/run.ts`) založí databázi přes `CREATE DATABASE` v databázi `prototypy`,
  spustí `prisma migrate deploy` a založí bucket přes S3 `CreateBucket`. globalTeardown databázi
  smaže (`DROP DATABASE ... WITH (FORCE)`), bucket vyprázdní a smaže. Databáze a buckety přerušených
  běhů starší než 6 hodin smaže další běh (čas je v názvu databáze, u bucketu `CreationDate`).
- Vývojový klíč Garage dostal v `docker/garage/init.mjs` právo zakládat buckety (`UpdateKey`,
  `allow.createBucket`), admin API Garage není z hostitele dostupné. Projeví se po `docker compose up -d`.
- Sdílená `prototypy_test` (`docker/postgres/init.sql`) a bucket `prototypes-test` se už nepoužívají,
  init skript Postgresu i bucket z `BUCKETS` jsou pryč. Ve stávajících volumech zůstanou, nevadí.
- Ověřeno dvěma souběžnými běhy `test:int`: každý měl svou databázi, oba se stejným výsledkem
  (127 prošlo, 72 červených testů B03), po doběhu žádná databáze ani bucket běhu nezůstaly.
**Proč:** implementátor a reviewer spouštějí testy současně; sdílená databáze a bucket se navzájem
mazaly v `beforeEach`.
**Alternativy:** prefix klíčů ve sdíleném bucketu (aplikace by potřebovala proměnnou s prefixem
jen kvůli testům); databáze podle PID (PID se v různých kontejnerech opakuje).
**Stav:** čeká na potvrzení

## 2026-12-06 B03 Implementace kontrol, čtení ZIPu pro B07 a provider databáze
**Kdo:** be-dev
**Rozhodnutí:**
- `yauzl` v `dependencies` a `@types/yauzl` v `devDependencies` workspace `backend` (instalace
  `-w backend` z kořene, zámek v kořenovém `package-lock.json`).
- Čtení archivu je oddělené od pravidel: `ZipArchive` v `src/checks/zip-archive.ts`
  (`ZipArchive.open(path)`, `entries`, `openReadStream(entry)`, `close()`). Položka nese `path`
  (jméno s `\` převedeným na `/`, tak ho hlásí chyby), `segments` (bez prázdných a `.` segmentů,
  `segments.join('/')` je klíč pro uložení v B07), `isDirectory`, `isSymlink`, deklarovanou `size`
  a `decodable`. `ArchiveChecker.check(path)` archiv otevře, vyhodnotí pravidla a zavře; B07 ho po
  kontrole otevře znovu a proudově ukládá soubory (`!isDirectory`) pod `segments.join('/')`.
  `openReadStream` kontroluje skutečnou velikost proti deklarované (`validateEntrySizes`).
- K3 porovnává normalizované segmenty, `./index.html` tedy projde a B07 ho uloží jako `index.html`.
- K1 se hlásí i tehdy, když některá položka je šifrovaná nebo komprimovaná metodou, kterou yauzl
  nerozbalí (jiná než stored a deflate): B07 by takový archiv nerozbalil a FR-07 chce odmítnutí
  před uložením. Viz Q-B03-4.
- Chyba čtení dočasného souboru (`stat`) se neohlásí jako K1, propadne jako výjimka (500): jde
  o chybu serveru, ne o vadný upload. Jako K1 se hlásí jen chyba čtení ZIPu z yauzl.
- S2 i S3 se vyhodnotí obě (všechny chyby najednou), jen neplatný formát (S1) zbylá pravidla
  přeskočí. Chyba DB se zaloguje (`Logger.error`) a vyhodí `ServiceUnavailableException`.
- K2 hláška formátuje limit stejně jako `formatSize` na FE (cs-CZ, B/kB/MB/GB po 1024), funkce je
  zkopírovaná do `archive-checker.ts`, protože BE a FE nesdílí kód.
- `PrismaModule` (`src/prisma/`) je globální, poskytuje `PrismaService extends PrismaClient`
  (adaptér `PrismaPg` s `DATABASE_URL`, připojí se při prvním dotazu, odpojí v `onModuleDestroy`)
  a token `PrismaClient` přes `useExisting`. Služby injektují `PrismaClient`, testy jim předají
  vlastního klienta. `ChecksModule` exportuje `ArchiveChecker` a `SubdomainChecker`. Oba moduly
  jsou v `AppModule`, takže DI ověří každý test, který startuje aplikaci; B07 si `ChecksModule`
  importuje do svého modulu.
**Proč:** ticket B03 a zadání ponechává tyto podrobnosti na implementaci; B07 má znovu použít
normalizaci cest a čtení položek bez druhé implementace.
**Stav:** čeká na potvrzení

## 2026-12-06 F03 Konce řádků v popisu změny
**Kdo:** hlavní agent podle review F03
**Rozhodnutí:** backend před kontrolou délky popisu a uložením převede `\r\n` na `\n` (doplněno do
`api.md` a B07).
**Proč:** reviewer zachytil, že Chrome i Firefox posílají z FormData každý konec řádku jako `\r\n`;
500znakový popis s 10 řádky dorazil s 508 znaky a backend by ho odmítl, přestože ho formulář přijal.
**Stav:** čeká na potvrzení

## 2026-12-06 B04 Rozhraní StorageService a FaultService (pro B07 až B09)
**Kdo:** be-dev (testy B04)
**Rozhodnutí:**
- `StorageModule` (`src/storage/storage.module.ts`) exportuje `StorageService` a re-exportuje
  `FaultsModule` (`src/faults/`), takže B07 až B09 i obsluha prototypů dostanou stejnou instanci
  `FaultService`. Testy úložiště skládají modul `[ConfigModule, StorageModule]` bez `AppModule`,
  testy obsluhy berou obě služby z aplikace přes `app.get(..., { strict: false })`: implementace
  musí modul zapojit do `AppModule` (testy B04 ho nepřidávají, `app.module.ts` je v review B03).
- `src/storage/storage.service.ts`:
  ```ts
  interface VersionRef { prototypeId: string; versionNumber: number }
  interface FileToWrite { path: string; body: Readable | Uint8Array | string; size?: number }
  interface StoredFile { body: Readable; contentType: string; contentLength: number }
  function versionPrefix(v: VersionRef): string            // `<id>/v<n>/`, také Version.storagePath
  class StorageService {
    writeFiles(v: VersionRef, files: Iterable<FileToWrite> | AsyncIterable<FileToWrite>): Promise<string[]>
    read(v: VersionRef, path: string): Promise<StoredFile | null>
    deleteKeys(prototypeId: string, keys: readonly string[]): Promise<void>   // SVC-06
    deletePrefix(prototypeId: string): Promise<void>                          // SVC-04
  }
  ```
- Chyby (`src/storage/storage.errors.ts`): `writeFiles` odmítá jen `StorageWriteError` s `writtenKeys`
  (klíče, které opravdu vznikly, i když selže zdroj souborů nebo proud položky) a `cause`;
  `deleteKeys` a `deletePrefix` jen `StorageDeleteError` s `cause`. Příčina `InvalidStorageKeyError`
  = klíč mimo `<id>/v<n>/` resp. `<id>/`, `SimulatedFaultError` = registrovaná simulace, jinak chyba S3
  nebo zdroje. B07 až B09 tak chytají jednu třídu na operaci a text chyby do historie skládají samy.
  `read` s cestou mimo verzi odmítne přímo `InvalidStorageKeyError`, chybějící objekt je `null`.
- Platné klíče: `prototypeId` je UUID (malá písmena), `versionNumber` celé číslo >= 1, cesta je
  neprázdná, relativní, bez `\`, bez prázdných segmentů a bez `.` a `..`. `deleteKeys` ověří všechny
  klíče před prvním smazáním a smaže nic, když je některý neplatný. `deletePrefix('')` tedy nikdy
  nevyprázdní bucket. Obojí maže po dávkách s nejvýš 1000 klíči, prefix čte se stránkováním.
- Content-Type podle přípony z `mime-types` (bez ohledu na velikost písmen), neznámá přípona nebo
  žádná `application/octet-stream`. Proud se nahrává bez načtení celého souboru do paměti
  (test zapisuje 6 MiB proud).
- `src/faults/fault.service.ts`:
  ```ts
  type Fault = { kind: 'serving'; subdomain: string }
             | { kind: 'write'; prototypeId: string }
             | { kind: 'delete'; prototypeId: string };
  class FaultService {
    register(f: Fault): () => void                         // vrací odregistrování
    during<T>(f: Fault | null, fn: () => Promise<T>): Promise<T>
    isActive(f: Fault): boolean
  }
  ```
  Registrace téže chyby se sčítají a odregistrování je idempotentní, souběžné požadavky si chybu
  nesundají. Subdoména se porovnává malými písmeny. `serving` = obsluha prototypu na subdoméně vrací
  500 (AK-12, 13, 22); `write` = `writeFiles` prototypu selže před prvním zápisem (AK-27); `delete` =
  `deleteKeys` i `deletePrefix` prototypu selžou a nic nesmažou (AK-26). B07 registruje `write` až
  po založení prototypu (id), B08 pro `CHYBA_ZAPISU` (změna ukazatele v DB) ověří
  `isActive({ kind: 'write', prototypeId })` a vyhodí `SimulatedFaultError` sám.
  `FaultService` nezávisí na `DEMO_FAULTS`, parametr `simulate` hlídá API (B07).
**Proč:** ticket B04 chce seznam zapsaných klíčů pro SVC-06 a simulaci co nejvíc skutečnou cestou
(plán, Simulace chyb). Jedna třída chyby na operaci a `writtenKeys` i při chybě zdroje dovolí B07
uklidit přesně to, co vzniklo, ať selže archiv, limit velikosti nebo S3.
**Alternativy:** `writeFile` po jednom souboru a seznam klíčů vede volající (každý volající by
opakoval totéž); simulace jen podmínkou v B07 (netestovala by skutečnou obsluhu ani adaptér).
**Stav:** čeká na potvrzení

## 2026-12-06 B04 Chování obsluhy prototypů, které testy vyžadují
**Kdo:** be-dev (testy B04)
**Rozhodnutí:**
- Cesta se procentově dekóduje celá, pak dělí podle `/`. Segment `..` nebo `.`, zpětné lomítko
  (i jako `%5c`) a neplatné kódování dají `404` (ne `500`). `..` vede na 404 i tehdy, když by cesta
  zůstala uvnitř verze (`/docs/../styles.css`). Query string se ignoruje (`/styles.css?v=3`).
- `/docs` bez koncového lomítka je `404`, nepřesměrovává se (Q-B04-1).
- Jiná metoda než `GET` a `HEAD` vrátí `405` s `Allow: GET, HEAD` (RFC 9110), i na neexistující cestě.
- Host prázdný, holá doména, host mimo doménu nebo s více labely: `404`. Host s portem a velkými
  písmeny se obslouží (B02 `resolveSite`).
- `Cache-Control: no-cache` a `X-Content-Type-Options: nosniff` testy ověřují u `200` na `GET`
  i `HEAD`. Odpověď prototypu nenastavuje cookie.
- Testy posílají cestu přes `rawRequest` (`test/harness/prototypes.ts`, `node:http`): supertest
  ji parsuje přes WHATWG URL, který `..`, `%2e%2e` i `\` vyřeší ještě před odesláním, traversal by
  na server vůbec nedorazil. Testovací data zakládá `seedPrototype` přímo v DB a bucketu
  s explicitním `Content-Type`, test tak projde, ať obsluha bere typ z S3 nebo z přípony.
**Proč:** ticket určuje pravidla cesty, ne tyto okraje; 500 na neplatném kódování by test
dostupnosti a návštěvníci viděli jako výpadek.
**Stav:** čeká na potvrzení

## 2026-12-06 F04 Detail prototypu: podoba, kterou testy vyžadují
**Kdo:** fe-dev (testy F04)
**Rozhodnutí:**
- Nadpis `h1` je subdoména (`demo-klient`) v IBM Plex Mono. Odkaz na prototyp (`url`, nový panel,
  `noopener`) má přístupné jméno subdoména nebo host (`demo-klient.proto.localhost`), může být
  přímo v nadpisu. Pod ním věta „Založil jnovak, 20. 10. 2026 10:00“ (test hledá
  `založil jnovak` a čas za ním). Test routy `/prototypy/p-demo-klient` proto čeká nadpis
  `demo-klient` místo dočasného „Prototyp“.
- „Nahrát novou verzi“ je odkaz (role `link`) na `/prototypy/:id/nova-verze`, „Smazat prototyp“
  tlačítko v barvě `error` (obrys, destruktivní).
- Dvě tabulky pojmenované nadpisem sekce: `table` „Verze“ a pod ní `table` „Historie“.
- Verze: sloupce `Verze`, `Nahrál`, `Nahráno`, `Popis`, `Velikost`, `Soubory` a sedmý sloupec
  s akcí, všechny buňky `td`. První buňka začíná `v3`, aktuální verze má v ní štítek „Aktuální“
  (`Chip color="warning"` podle záznamu F01 o tématu). Popis `null` = prázdná buňka. Velikost
  přes `formatSize`, soubory jen číslo. Číslo verze, login a čas v mono. Pořadí z API.
- „Nastavit jako aktuální“ je tlačítko v řádku každé neaktuální verze, u aktuální chybí (UC-03 3a).
  Návrat se spouští bez potvrzovacího dialogu (UC-03 ho nemá).
- Historie: sloupce `Čas`, `Uživatel`, `Akce`, `Verze`, `Výsledek`, `Chyba`. Akce česky „Nový
  prototyp“, „Nová verze“, „Návrat na verzi“, „Smazání“, výsledek „úspěch“ / „neúspěch“ (test bez
  ohledu na velikost písmen), verze `v2` nebo prázdná. F05 tytéž názvy převezme.
- Návrat: `POST .../current-version` s JSON `{ versionNumber }` (s `simulate` jen při volbě),
  během požadavku `DeployProgress` na stránce a neaktivní „Nastavit jako aktuální“ i „Smazat
  prototyp“. Po odpovědi 200 (`USPECH` i `NEUSPECH`) se detail znovu načte. Chyba požadavku
  (409, 404, výpadek) = `Alert` s `errorText()`.
- Smazání: dialog (role `dialog`) s větou „Smazat prototyp `demo-klient` včetně všech verzí?
  Subdoména se uvolní.“, subdoména v mono, tlačítka „Zrušit“ a „Smazat prototyp“ (`error`).
  Zrušit i Escape nic nepošlou. Po potvrzení se dialog zavře a průběh i výsledek jsou na stránce
  na stejném místě jako u návratu. `USPECH` přejde na `/` a seznam ukáže „Prototyp demo-klient
  byl smazán.“, smazaný prototyp v obnoveném seznamu není. `NEUSPECH` zůstane na detailu
  s výsledkem „Smazání se nezdařilo“, obnoví historii a „Smazat prototyp“ jde znovu.
- Simulace (jen `demoFaults`): na stránce `SimulateChoice` pro návrat s volbami Nedostupnost
  a Chyba zápisu (B08), v dialogu smazání druhý `SimulateChoice` jen s Chybou mazání (B09).
  Obě skupiny se jmenují „Simulace chyby“; při otevřeném dialogu je stránka pro čtečky skrytá.
- Načítání `role="status"` „Načítání…“. Chyba načtení `Alert` s hláškou z backendu, u 404 (i
  smazaný prototyp) bez tabulek a akcí a s odkazem „Zpět na seznam prototypů“.
- Chyba opakovaného načtení se starými daty (seznam i detail): data zůstanou, `Alert` řekne, že se
  je „nepodařilo obnovit“, a připojí hlášku. Odsazení od tabulky ověří snímek.
- Klik do řádku seznamu s neprázdným výběrem textu detail neotevře (test výběr nastaví přes
  `Range`, klik přes `fireEvent`, protože `user.click` by výběr zrušil).
- Stavový backend pro testy akcí je v testu detailu (`backend()`, `action()`); `historyEntry()`
  ve `fixtures.ts` je nově exportovaný.
**Proč:** ticket, design a UC určují obsah, ne texty, role a rozložení. Dialog zavřený po potvrzení
drží průběh a výsledek všech akcí na jednom místě jako u nahrání. Návrat je vratný a UC-03 potvrzení
nemá, smazání ano.
**Alternativy:** průběh a výsledek smazání uvnitř dialogu (druhé místo pro výsledek, dialog by se
musel zavírat dvakrát); jedna sdílená volba simulace pro obě akce (Chyba mazání u návratu nedává smysl).
**Stav:** čeká na potvrzení

## 2026-12-06 F04 Doplňky z review F02 a F03, které testy pokrývají a které ne
**Kdo:** fe-dev (testy F04)
**Rozhodnutí:**
- Testy jen jako pojistka, kód F03 je už splňuje: určitá linka podle `upload` (`aria-valuenow`,
  „odesláno 1 kB z 4 kB“, přechod na „čeká se na výsledek“), neaktivní pole včetně simulace během
  požadavku, `trim()` popisu, vynulování času při novém pokusu (falešné časovače
  s `shouldAdvanceTime`), nové načtení prototypu po `USPECH` i `NEUSPECH` nové verze.
- Padají a čekají na opravu: `422` s prázdným tělem (dnes `TypeError` v `checkErrorsOf`, stránka
  spadne), skutečná délka po výsledku (test posune `Date` bez tiku časovače, jako když prohlížeč
  na pozadí intervaly zpomalí), výběr textu v řádku, hláška při chybě opakovaného načtení.
- 63znaková subdoména a dlouhý login při 1024 px: jsdom nepočítá rozvržení, komponentový test
  by ověřil jen CSS vlastnost. Ověří se snímkem seznamu i detailu při šířce 1024 px s takovými
  daty (zalomení nebo zkrácení s plným textem v `title`, jak ticket dovoluje).
**Stav:** čeká na potvrzení

## 2026-12-06 B04 Implementace úložiště a obsluhy prototypů
**Kdo:** be-dev (implementace B04)
**Rozhodnutí:**
- `S3Client` adaptéru má `requestChecksumCalculation: 'WHEN_REQUIRED'`. Při výchozím nastavení SDK
  obalí proudové tělo do `aws-chunked` proudu, který chybu zdrojového proudu (useknutá položka
  archivu) přepošle jako událost `error` bez posluchače a shodí celý proces. `DeleteObjects` dostane
  povinný kontrolní součet i tak. Zápis proudem do Garage (6 MiB test) jde podepsaný `UNSIGNED-PAYLOAD`.
- SDK chybu proudu těla samo nepozná a čekalo by na timeout socketu: `writeFiles` poslouchá
  `error` na proudu a požadavek zruší přes `abortSignal`, `cause` je pak původní chyba proudu.
  Při selhání zapisovaného souboru adaptér jeho proud zničí, ať zdroj (archiv) nezůstane otevřený.
- Řídicí znaky (`U+0000` až `U+001F`, `U+007F`) v cestě jsou pro adaptér neplatný klíč
  (`InvalidStorageKeyError`), i když je B03 odmítá už v K6. Ověřeno proti Garage: `DeleteObjects`
  s takovým klíčem selže celý (`MalformedXML`, XML 1.0 je neunese), smazaly by se tak ani ostatní
  klíče dávky. `deletePrefix` proto klíče s řídicími znaky (vzniklé jinou cestou než adaptérem) maže
  po jednom `DeleteObject`, ostatní dávkou. Odpověď `DeleteObjects` s neprázdným `Errors` (S3 vrací
  `200` i při selhání jednotlivých klíčů) je chyba.
- `deletePrefix` stránkuje `ListObjectsV2` přes `ContinuationToken` a každou stránku hned maže.
- `Content-Type` při zápisu je `mime-types` `contentType(přípona)`, textové typy tedy s
  `; charset=utf-8`. Bez přípony (`LICENSE`, `.htaccess`) `application/octet-stream`.
- Obsluha bere `Content-Type` a délku z objektu v S3 (zapsané podle přípony), při chybějícím typu
  podle přípony. Hlavičky jdou přes `res.writeHead`, ne `res.set`: Express 5 by k uloženému typu
  přidal charset. `HEAD` čte objekt jako `GET` a proud hned zavře (jeden kód, bez dalšího volání).
  Přerušený přenos po odeslání hlaviček se nehlásí, `pipeline` už oba proudy zavřel.
- Pořadí v obsluze: registrovaná nedostupnost (`500` na vše, simulace výpadku) před `405` a před
  dotazem do DB. Neplatná cesta vrátí `404` bez dotazu do DB. Pravidlo bezpečné cesty je jedna
  funkce `isSafePath` ve `storage.service.ts`, sdílená adaptérem i obsluhou.
- Rozhraní `FaultService` rozšířeno o `throwIfActive(fault)` (vyhodí `SimulatedFaultError`), B08
  ho může použít pro `CHYBA_ZAPISU` místo vlastní podmínky.
- Zapojení: `AppModule` importuje `StorageModule` (re-exportuje `FaultsModule`, jedna instance
  `FaultService`), `PrototypeSite` (`src/site/prototype-site.ts`) je provider `AppModule` a
  `SiteMiddleware` mu předá větev `prototype`.
**Proč:** zadání určuje chování, ne tyto okraje. Pád procesu na poškozeném archivu nebo uvíznutý
úklid prefixu by byly výpadky portálu (NFR-03, SVC-04, SVC-06).
**Alternativy:** `@aws-sdk/lib-storage` `Upload` (další závislost, multipart pro soubory prototypu
zbytečný); obalit tělo do vlastního `PassThrough` a chybu do něj nepřeposílat (složitější než vypnout
nepotřebný kontrolní součet).
**Stav:** čeká na potvrzení

## 2026-12-06 F04 Implementace detailu prototypu a doplňků z review F02 a F03
**Kdo:** fe-dev (implementace F04)
**Rozhodnutí:**
- Hlavička: `h1` je odkaz `ExternalLink` se subdoménou, vedle „Nahrát novou verzi“ (plné `ink`,
  hlavní akce detailu) a „Smazat prototyp“ (obrys `error`). Pod nadpisem `inkMuted` „Založil
  jnovak, 20. 10. 2026 10:00“, login a čas v mono. `PageTitle` dostal `subtitle` a zalamování:
  při dlouhé subdoméně přejdou akce na další řádek.
- Pořadí stránky: hlavička, průběh a výsledek akce (sloupec 640 px jako u nahrání), sekce
  „Verze“ (popisek sekce jako `h2`, pojmenuje tabulku přes `aria-labelledby`), pod ní „Historie“.
  Volba simulace návratu stojí v sekci Verze nad tabulkou.
- Aktuální verze: v první buňce pruh 3px `signal` (`border-left`, odsazení zmenšené o polovinu
  pruhu, aby čísla verzí lícovala) a `Chip color="warning"` „Aktuální“. Velikost a počet souborů
  zarovnané doprava v mono. „Nastavit jako aktuální“ obrysové tlačítko 13px v řádku.
- Návrat i smazání jsou jedna mutace; průběh je `DeployProgress` s `key={submittedAt}`, takže
  čas každé akce běží od nuly. Po výsledku (i `NEUSPECH`) se zneplatní `['prototypes']` a mutace
  čeká na nová data: tlačítka zůstanou neaktivní, dokud tabulka neukáže nový stav.
- Chyba požadavku akce (409, 404, 500, výpadek) je `Alert` s úvodem „Návrat na verzi N se
  nezdařil.“ / „Smazání se nezdařilo.“ a hláškou z backendu; samotné „Databáze neodpovídá.“
  neříkalo, co selhalo.
- Smazání `USPECH`: smazaný prototyp se hned odebere z cache seznamu (neprobliká), navigace na `/`
  se stavem `{ deleted: subdomain }`, cache detailu se zahodí a seznam se obnoví. Seznam ukáže
  `Alert severity="success"` s `role="status"`, subdoména v mono.
- Dialog smazání: bez titulku, otázka z UC-04 jako text dialogu (15px, 500) a jeho jméno.
  „Zrušit“ (obrys `ink`) má fokus po otevření, Enter tak nic nesmaže. Simulace v dialogu se
  po zavření vrací na „Žádná“. `closeAfterTransition={false}`: MUI jinak nechá stránku s
  `aria-hidden` po dobu doznívání dialogu (225 ms), čtečka by výsledek akce neviděla
  a testy ho přes `main` nenajdou.
- DELETE bez simulace jde bez těla (Q-F04-2), se simulací `{ simulate }`.
- Chyba načtení detailu: 404 ukáže jen hlášku backendu („Prototyp neexistuje.“) a odkaz zpět,
  jiná chyba „Prototyp se nepodařilo načíst. …“. Nadpis během načítání a při chybě „Prototyp“.
- Sdílené: `LoadAlert` (chyba dotazu; se starými daty „… se nepodařilo obnovit, zobrazené údaje
  nemusí být aktuální.“, odsazená od tabulky), `HistoryTable` a `labels.ts` (názvy akcí a výsledků)
  pro F05, `monoCell` a `fitColumn` v tématu pro všechny tabulky.
- Doplňky z review: klik do řádku seznamu s neprázdným výběrem textu detail neotevře;
  `DeployProgress` při příchodu výsledku vezme skutečný čas v úklidu efektu intervalu;
  `UploadForm` čte `errors` z 422 přes `?.`, prázdné tělo ukáže „Požadavek selhal (HTTP 422).“
- `ExternalLink` už nemá `nowrap`, ale `overflow-wrap: anywhere`: 63znaková subdoména se
  v seznamu při 1024 px nevešla (sloupec „Nahráno“ byl oříznutý). Zalomí se u pomlčky, celý text
  zůstane vidět, `title` proto není potřeba. Ověřeno snímky seznamu i detailu při 1024 px
  s 63znakovou subdoménou a 17znakovým loginem, bez vodorovného přetečení.
- Oprava testu: „USPECH přejde na seznam s potvrzením“ hledal větu přes
  `findByText(/Prototyp demo-klient byl smazán/)`. Ten porovnává jen vlastní text prvku, takže
  vyžadoval subdoménu bez vlastního prvku, a tím bez mono, což odporuje `design.md`. Test teď
  ověřuje `findByRole('status')` a `toHaveTextContent`. Ostatní testy jsem neměnil.
**Proč:** design určuje prvky, ne rozložení detailu, chování po akci ani texty chyb.
**Alternativy:** zkrácení subdomény s plným textem v `title` (ticket ho dovoluje, ale skrývá údaj,
který je na stránce hlavní); pruh aktuální verze přes `box-shadow: inset` (bez posunu obsahu, ale
stín je v designu zakázaný prvek, i když tady jen kreslí čáru).
**Stav:** čeká na potvrzení

## 2026-12-06 B03 Oprava po review kolo 1: limit položek, K6, lokální hlavičky
**Kdo:** hlavní agent (body 1-7 podle review), be-dev (provedení a podrobnosti níže)
**Rozhodnutí hlavního agenta:**
1. Nový limit `MAX_ARCHIVE_ENTRIES` (výchozí 20000, NFR-07, v `.env.example`). Archiv s víc
   položkami dostane jen K2 „Archiv obsahuje víc než 20 000 položek.“, ostatní pravidla archivu se
   nevyhodnotí. Důvod: centrální adresář se drží v paměti, 3 miliony prázdných `.js` (272 MB)
   shodily Node na OOM.
2. K6 odmítá řídicí znaky U+0000-U+001F a U+007F v cestě a cestu delší než 1000 B UTF-8 (Garage
   selže na PUT, DeleteObjects vrátí MalformedXML).
3. Soubory se stejnou cestou po normalizaci (`index.html` dvakrát, `a//b.html` a `a/b.html`,
   `./index.html` a `index.html`) jsou K6.
4. Kontrola přečte lokální hlavičku každé položky, offset mimo soubor je K1.
5. Symbolický odkaz se pozná i u hostitele 19 (OS X), nejen 3 (Unix).
6. K5: `.env*` platí i pro jméno složky, viz Q-B03-1.
7. Doplnit testy pro mutace, které review nechalo přežít.
**Podrobnosti (be-dev):**
- `ZipArchive.open(path)` čte jen koncový záznam, `entryCount` je z něj. `ArchiveChecker` ho porovná
  s limitem dřív, než zavolá `readEntries()`, takže archiv nad limitem se nečte vůbec (ověřeno:
  archiv z review se 3 miliony položek dá K2, proces 123 MB RSS). Pořadí: K1 otevření, limit
  počtu, K1 čtení adresáře a lokálních hlaviček, ostatní pravidla. Archiv s poškozeným adresářem
  a počtem nad limitem tedy dostane K2, ne K1. Počítají se všechny položky včetně adresářů,
  limit včetně („víc než“).
- Číslo v hlášce formátuje `Intl.NumberFormat('cs-CZ')`, oddělovač tisíců je nezlomitelná mezera
  (U+00A0), tedy `20 000` jako v typografii. Tvar „položek“ je pevný (limit 2-4 by zněl špatně,
  takový limit nemá smysl).
- `readEntries()` čte centrální adresář a ke každé položce `readLocalFileHeader({ minimal: true })`.
  Chyba čtení (offset mimo soubor, špatná signatura, data přesahují konec souboru) je K1.
- `ArchiveEntry` už nenese `raw` (yauzl `Entry` drží buffer jména, extra polí i komentáře).
  Nová pole: `key` (= `segments.join('/')`, klíč pro uložení), `dataStart` (z lokální hlavičky),
  `compressedSize`, `deflated`. `openReadStream(entry)` čte přes `openReadStreamLowLevel`
  a nedekódovatelnou položku odmítne. `openReadStreamLowLevelPromise` v yauzl 3.4.0 je chybný
  (volá `openReadStream`), proto callback.
- **Pro B07:** yauzl neověřuje CRC32 dat. U deflate ověří skutečnou velikost proti deklarované až
  při čtení proudu (archiv z review s deklarovanými 10 B a 10 MB dat kontrolou projde, proud
  skončí chybou). U stored položek yauzl odmítne adresář, když se velikosti liší. B07 musí chybu
  proudu brát jako selhání uložení, případně si CRC32 počítat sám.
- K6 jedna chyba na položku v pořadí: `..` nebo `/` („Neplatná cesta `<cesta>`.“), řídicí znak
  („Cesta `<cesta>` obsahuje řídicí znak.“), délka („Cesta `<cesta>` je delší než 1000 bajtů.“),
  symbolický odkaz. Řídicí znaky se hledají v dekódovaném jménu: jméno bez příznaku UTF-8 yauzl čte
  v CP437, kde bajty 0x01-0x1F a 0x7F jsou grafické znaky (`◙`, `⌂`), do klíče S3 se tedy řídicí
  znak nedostane a jméno projde; NUL zůstane U+0000 a neprojde. Délka se měří na klíči (bez
  prázdných a `.` segmentů) v bajtech UTF-8, mez 1000 je pevná (1024 B limit klíče S3 minus prefix
  `<id>/v<n>/`), ne konfigurace. Řídicí znak a délka platí i pro záznamy adresářů. V `file`
  a hlášce zůstává cesta beze změny (JSON znaky escapuje, FE vypisuje text).
- Duplicita: jen mezi soubory (záznamy adresářů se neukládají), podle klíče, s rozlišením velikosti
  písmen a bez normalizace Unicode (klíče S3 jsou bajty, `Index.html` a `index.html` jsou dva
  objekty). Jedna chyba na klíč „Archiv obsahuje soubor `<klíč>` vícekrát.“, `file` je klíč.
- K5: všechny souborové vzory platí i pro jména složek (Q-B03-1), regex `FORBIDDEN_NAME` pro
  soubor i každý segment složky, `FORBIDDEN_FOLDER` jen pro složky.
- Harness: `test/harness/zip-declared-size.ts` přejmenován na `zip-patch.ts` s obecným
  `patchEntry(zip, name, { size, flags, compressionMethod, compressedSize, localHeaderOffset,
  rename })`, `withDeclaredSize` zůstal jako zkratka, nový `withEntryCount`. `buildZip` umí
  `{ data, mode }` (soubor s unixovými právy), `{ dir: true, mode }` a `{ symlink, os }`.
- Test „K6: řídicí znak“ z této opravy jsem po prvním běhu upravil (jména s `č`): fflate nastaví
  příznak UTF-8 jen u jmen s ne-ASCII znakem a bez něj by test ověřoval CP437, ne řídicí znak.
  Chování CP437 má vlastní test.
**Proč:** review kolo 1 (VRACENO) a zadání SVC-01; podrobnosti zadání neurčuje.
**Stav:** čeká na potvrzení

## 2026-12-06 B05 Čtecí API: podrobnosti, které testy vyžadují
**Kdo:** be-dev (testy B05)
**Rozhodnutí:**
- Časy v odpovědích jako `Date.toISOString()` (`2026-11-01T13:05:00.000Z`), testy porovnávají
  přesný řetězec. `sizeBytes` je v JSON číslo (v DB `BigInt`).
- `GET /api/prototypes` řadí podle subdomény po kódových bodech jako `Array.prototype.sort`
  (`demo-b` před `demo1`), stejně `GET /api/history/subdomains` (FE MSW handler řadí taky tak).
  Pozor: databáze má kolaci `en_US.utf8`, prosté `ORDER BY subdomain` dá `demo1` před `demo-b`.
- `GET /api/history` vrací záznamy od nejnovějšího (`api.md` to určuje jen u detailu, fixtures FE
  tak řadí i historii). Souhrn `failed` počítá `NEUSPECH` ve vyfiltrovaných záznamech.
- Filtr `subdomain` je přesná shoda s kopií subdomény v záznamu, vrací tedy záznamy všech
  prototypů, které subdoménu kdy měly (smazaný i nový). Historie v detailu je naopak jen podle
  `prototypeId`.
- `GET /api/history/subdomains` bere subdomény jen ze záznamů historie (`api.md`: „v historii“),
  aktivní prototyp bez záznamu v seznamu není.
- `from` a `to`: ISO 8601 datum a čas s časovou zónou (`Z` nebo `±hh:mm`), volitelně se zlomky
  sekund. `400 {"message"}` pro jiný formát (i když ho `Date` přijme, např. `11/01/2026` nebo `1`),
  samotné datum, čas bez zóny, neexistující den (`2026-11-31`) a opakovaný parametr (`from`
  i `subdomain`). Prázdná hodnota znamená bez filtru (jako MSW handler FE). `from` po `to` vrátí
  `200` s prázdným výsledkem. Viz Q-B05-1 a Q-B05-2.
- Detail smazaného, neexistujícího i prototypu s neplatným UUID (`p-demo-klient`, `abc`, UUID
  s příponou) vrací `404 {"message": "Prototyp neexistuje."}`, ne `400` ani `500` (text jako MSW
  handler FE, navazuje na Q-F04-1).
- Zápisové metody (`POST`, `PUT`, `PATCH`, `DELETE`) na `/api/history`, `/api/history/:id`
  a `/api/history/subdomains` vrací `404` nebo `405` a historie se nezmění. Testy posílají
  `X-Portal-Request: 1`, jinak by odpověděla `403` brána z B02. Tyto testy a testy `401` bez session
  procházejí už teď (brána B02, žádná routa), jsou pojistkou proti budoucí změně.
- Kostra typů odpovědí `src/api/api.types.ts` (podle `api.md`). Data testů zakládá
  `test/harness/records.ts` (`seedRecords`) jen v DB, s časy, autory, popisy a historií;
  `seedPrototype` z B04 tohle neumí. Verze a historie se vkládají v jiném pořadí, než je má API
  vrátit, aby řazení nemohlo projít náhodou.
- Testy `GET /api/config` s jinou konfigurací mění `PROTOTYPE_DOMAIN`, `MAX_ARCHIVE_BYTES`
  a `DEMO_FAULTS`, ne `PORTAL_HOST`: agent harnessu posílá pevný `Host: portal.proto.localhost`.
**Proč:** ticket B05 a `api.md` tyto podrobnosti neurčují, FE je potřebuje stabilní (řazení,
hlášky, formát hranic období).
**Stav:** čeká na potvrzení

## 2026-12-06 F05 Testy historie nasazení: ovládání filtru a chování období
**Kdo:** fe-dev (testy F05)
**Rozhodnutí:**
- Filtr jsou čtyři pole nad tabulkou: nativní select „Měsíc“ (rychlá volba, měsíce jako
  `listopad 2026` z `Intl`, velikost počátečního písmene volná, navíc volba „Vlastní období“),
  pole „Od“ a „Do“ (`type="date"`) a nativní select „Subdoména“ („Všechny“ a subdomény
  z `/api/history/subdomains` v pořadí z API). Nativní select kvůli klávesnici a jednoduchosti,
  vzhled sjednotí téma.
- Volba měsíce vyplní Od a Do (1. a poslední den), ruční změna dat přepne Měsíc na „Vlastní
  období“. Výchozí je aktuální měsíc podle místního času (1. 12. 0:30 v Praze je prosinec).
- Den „Do“ patří do období celý: dotaz jde s `from` = půlnoc dne Od a `to` = půlnoc dne po Do,
  obojí v místním čase převedené na ISO. Testy přijmou `Z` i posun, porovnávají okamžiky
  (rozdíl přes přechod času: březen 743 h, den 25. 10. 25 h).
- „Všechny“ parametr `subdomain` vůbec nepošle (ne prázdný řetězec).
- Začátek po konci: aspoň jedno z polí je `aria-invalid` s popisem (helper text) a dotaz
  s `from >= to` neodejde. Prázdné pole testy neurčují.
- Souhrn je jeden text „4 změny, 1 neúspěšná“ z `summary` odpovědi, tvary přes `plural`; čísla
  smějí být ve vlastních prvcích. Ukazuje se i u prázdného období („0 změn, 0 neúspěšných“) vedle
  jedné věty s „žádné záznamy“ místo tabulky.
- Tabulka: sloupce Čas, Uživatel, Subdoména, Akce, Verze, Výsledek, Chyba. Subdoména je prostý
  text v mono, ne odkaz: smazaný prototyp nemá kam vést. Čas, uživatel, subdoména a verze mono,
  výsledek barvou `ok` / `error`. `HistoryTable` z F04 sloupec Subdoména nemá, implementace F05
  ho přidá volitelně (detail ho nepotřebuje).
- Chyba `/api/history/subdomains`: `Alert` s hláškou, záznamy se načtou a Subdoména nabízí jen
  „Všechny“. Chyba historie: `Alert` „… se nepodařilo načíst.“ s hláškou, filtr zůstane.
- Sdílené pro testy: `historyResponse()` a `subdomainsOf()` v `src/test/handlers.ts` (výchozí
  handler je používá), data AK-18 a `historyBackend()` se záznamem dotazů v `src/test/history.ts`.
  Krajní záznamy AK-18 leží přesně na půlnocích místního času a minutu před nimi.
- Testy falšují jen `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), časovače zůstávají
  skutečné kvůli user-event a MSW.
- Testy jsem ověřil proti dočasné implementaci (pak vrácena na kostru) a jejím záměrným chybám:
  měsíc v UTC, Do bez celého dne, `+24 h` místo dalšího kalendářního dne, prázdné `subdomain`,
  odeslání obráceného období a špatný tvar „neúspěšné“ testy zachytí.
**Proč:** ticket a FR-17 určují obsah filtru a souhrnu, ne ovládací prvky, význam „do“ ani texty.
**Alternativy:** přepínání měsíců šipkami (do vzdáleného měsíce mnoho kliků); Do jako exkluzivní
hranice (uživatel čte „do 29. 3.“ včetně 29. 3.); filtr v URL (zadání sdílení odkazu nechce).
**Stav:** čeká na potvrzení

## 2026-12-06 B06 Rozhraní notifikací pro B07 až B09
**Kdo:** be-dev (testy B06)
**Rozhodnutí:**
- `NotificationsModule` (`backend/src/notifications/`) exportuje `EmailNotifier` a `SlackNotifier`,
  konfiguraci berou z `APP_CONFIG`. Obě metody vrací `Promise<NotificationResult>` a nikdy nevyhodí:
  `{ status: 'SENT' }` doručeno, `{ status: 'LOGGED' }` kanál není nakonfigurovaný a zpráva šla jen
  do logu, `{ status: 'FAILED', error }` nedoručeno, `error` je česká hláška bez tajemství.
  B07 až B09 z toho vyplní krok v `DeployResult.steps`: `SENT` a `LOGGED` = `OK`, `FAILED` = `CHYBA`
  s `detail: error`. Výsledek změny na tom nezávisí (SVC-07, SVC-09).
- `EmailNotifier.sendFailure({ to, subdomain, action, versionNumber, error, url })`, `action` je
  `NOVY_PROTOTYP | NOVA_VERZE | NAVRAT_VERZE` (smazání e-mail neposílá, B09), `versionNumber` číslo
  verze, která se nepovedla, `to` e-mail ze session, `url` adresa prototypu `https://<sub>.<doména>/`
  jako `DeployResult.url` (Q-B06-1). Prostý text, předmět obsahuje subdoménu, tělo akci česky
  (popisky jako `frontend/src/labels.ts`), číslo verze („verze N“), popis chyby a odkaz.
  Prázdné `to` (Q-B02-4): nic se neodešle, `FAILED` a řádek `[EMAIL]` se všemi údaji.
- `SlackNotifier.send(message)`, `message` je
  `{ action: 'NOVY_PROTOTYP' | 'NOVA_VERZE' | 'NAVRAT_VERZE', url, versionNumber, description, author }`
  (u návratu číslo a popis vybrané verze) nebo `{ action: 'SMAZANI', subdomain, author }`. `author`
  je jméno uživatele ze session (Q-B06-2), `description` může být `null`. Webhook dostane `POST`
  s JSON `{ "text": ... }`, text česky s popiskem akce. `&`, `<`, `>` z popisu a jména se escapují
  podle Slacku, jinak by popis mohl vytvořit zmínku `<!channel>` nebo podvržený odkaz.
- Nová proměnná `NOTIFICATION_TIMEOUT_MS`, výchozí 5000: celý požadavek na webhook a u SMTP
  timeout spojení, uvítání i nečinnosti socketu. Nasazení je synchronní, výchozí timeouty
  nodemaileru (až minuty) by zdržely odpověď. Testy ji zkracují na 300 ms. Implementace ji doplní
  do `AppConfig`, `loadConfig` a `.env.example`.
- Bez konfigurace (`SMTP_HOST`, `SLACK_WEBHOOK_URL` prázdné) jeden řádek přes Nest `Logger`
  začínající `[EMAIL]` resp. `[SLACK]` se všemi údaji. Heslo SMTP ani URL webhooku (obsahuje
  tajný token) se nesmí objevit v žádném logu ani v `error`, ani při chybě. Testy zachytávají
  `Logger` (instance i statické metody), proto se loguje přes něj, ne přes `console`.
- Gmail: `SMTP_HOST=smtp.gmail.com`, `SMTP_SECURE=true` (port 465, TLS od začátku spojení),
  `SMTP_USER` adresa účtu, `SMTP_PASSWORD` heslo aplikace. `SMTP_SECURE` i přihlašovací údaje se
  musí předat do transportu, testy to ověřují (TLS proti Mailpitu bez TLS selže, přihlášení proti
  stubu s `AUTH PLAIN`). Mailpit přihlášení nenabízí, proto ho stub nahrazuje jen v tomto testu.
- `nodemailer` zatím není v závislostech, přidá ho implementace (testy na něm nezávisí).
- Testovací harness: `test/harness/mailpit.ts` (jedinečný příjemce na test kvůli sdílenému Mailpitu,
  čekání na zprávu, úklid vlastních zpráv), `slack-stub.ts`, `smtp-stub.ts`, `logs.ts`,
  `notifications.ts`. Nejsou v `harness/index.ts`, importují se přímo; B07 až B09 je můžou použít.
**Proč:** ticket B06 a SVC-07, SVC-09 určují obsah, ne tvar rozhraní, timeout e-mailu, escapování
ani zacházení s tajemstvími.
**Alternativy:** metody `void` (B07 by nevěděl, jestli krok označit `CHYBA`); samostatné
`SLACK_TIMEOUT_MS` a `SMTP_TIMEOUT_MS` (zbytečně dvě proměnné); Slack `blocks` (pro obsah z tabulky
stačí `text`).
**Stav:** čeká na potvrzení

## 2026-12-06 B05 Čtecí API: implementace
**Kdo:** be-dev (implementace B05)
**Rozhodnutí:**
- Modul `src/api/` (`ApiModule`): `ConfigController`, `PrototypesController`, `HistoryController`
  čtou přímo přes `PrismaClient`, bez služby navíc. Sdílené převody, `prototypeUrl` a výjimka
  `prototypeNotFound()` (`404 {"message": "Prototyp neexistuje."}`) jsou v `api.mappers.ts`,
  B07 až B09 je použijí pro `DeployResult` a 404 u verzí.
- Řazení podle subdomény (seznam, `/api/history/subdomains`) dělá aplikace v JS po kódových
  jednotkách, ne SQL `COLLATE "C"`: Prisma kolaci v `orderBy` neumí a raw SQL kvůli tomu nestojí za
  to. Aktivních prototypů a různých subdomén je málo.
- Historie se řadí `time desc, id desc`, `id` jen kvůli stabilnímu pořadí záznamů se stejným časem.
- Neplatné UUID odmítne regulární výraz před dotazem (Postgres by na sloupci `uuid` vyhodil chybu
  a z ní `500`). `ParseUUIDPipe` z Nestu nejde, vrací `400`.
- `from`/`to`: regulární výraz pro tvar a pak zpětná kontrola polí přes `Date.UTC`, protože
  `Date` přijme `2026-11-31` (posune na 1. 12.) i `24:00`. Hlášky `400`: „Parametr from musí být
  datum a čas ve formátu ISO 8601 s časovou zónou.“ a „Parametr subdomain smí být uveden jen
  jednou.“
- `sizeBytes` převádí `Number()` z `BigInt`, archiv je omezen `MAX_ARCHIVE_BYTES` hluboko pod
  `Number.MAX_SAFE_INTEGER`.
- `MAX_DESCRIPTION_LENGTH = 500` je exportovaná konstanta v `config.controller.ts` (odpovídá
  `VarChar(500)`), kontrola popisu v B07 ji má použít.
**Proč:** ticket a `api.md` určují chování, ne vnitřní členění a hlášky.
**Stav:** čeká na potvrzení

## 2026-12-06 B06 Notifikace: implementace
**Kdo:** be-dev (implementace B06)
**Rozhodnutí:**
- Testy B06 prošly beze změny, žádný se neupravoval.
- Závislosti `nodemailer` (10.x) a dev `@types/nodemailer`. `NOTIFICATION_TIMEOUT_MS` (výchozí
  5000) je v `AppConfig.notificationTimeoutMs`, `loadConfig` a `.env.example`. U SMTP se předává
  do `connectionTimeout`, `greetingTimeout`, `socketTimeout` i `dnsTimeout`, u Slacku jako
  `AbortSignal.timeout` celého `fetch` včetně těla odpovědi.
- E-mail je prostý text UTF-8. Předmět „Nasazení prototypu <sub> se nepovedlo“, tělo oslovení a
  řádky „Subdoména:“, „Akce:“ (český popisek), „Verze:“, „Odkaz:“, „Popis chyby:“. Řádek `[EMAIL]`
  v logu nese stejné údaje a příjemce. Bez `SMTP_HOST` vyhrává `LOGGED` i při prázdném `to`, kanál
  stejně není nakonfigurovaný.
- Slack text: první řádek `*<Akce>* prototypu <odkaz | subdoména>` (tučně v mrkdwn), pak „Verze: N“
  (u návratu „Aktuální je verze N“), „Autor:“ a „Popis změny:“ (u návratu „Popis verze:“). Popis
  `null` se píše jako „(bez popisu)“, aby řádek z tabulky SVC-09 nechyběl. Escapují se popis, autor
  i subdoména, odkaz ne (generuje ho portál).
- Hlášky `FAILED.error`: e-mail „E-mail o chybě se autorovi nepodařilo odeslat.“, bez e-mailu autora
  „E-mail o chybě nešel odeslat, autor změny nemá v přihlášení e-mail.“, Slack „... webhook vrátil
  HTTP N.“, „Slack neodpověděl do N ms ...“, jinak „Zprávu do Slacku se nepodařilo odeslat.“
  Technický důvod (zpráva a `cause` chyby) jde jen do logu na úrovni `warn`.
- Do logu se nikdy nedává celý objekt chyby, jen `name: message (cause)`, a z textu se vyřízne heslo
  SMTP a URL webhooku (`describeError`). Undici dává celou URL do hlášky „Failed to parse URL from
  ...“, takže chybně zadaná `SLACK_WEBHOOK_URL` by token jinak vypsala.
- Každý záznam v logu je jeden řádek, konce řádků z víceřádkového popisu se nahradí „ / “, aby se
  záznam v logu kontejneru nerozpadl.
- `ACTION_LABELS` jsou v `notification.ts` jako kopie `frontend/src/labels.ts`; sdílený balíček
  mezi FE a BE kvůli čtyřem řetězcům nestojí za to.
**Proč:** ticket a SVC-07, SVC-09 určují údaje, ne formulaci, formát ani zacházení s chybami.
**Stav:** čeká na potvrzení

## 2026-12-06 B06 Notifikace: opravy po review
**Kdo:** be-dev (doladění B06 po review)
**Rozhodnutí:**
- `NOTIFICATION_TIMEOUT_MS` u e-mailu je jeden deadline na celé odeslání: `signal:
  AbortSignal.timeout(...)` v `sendMail` (nodemailer 10 ho u SMTP transportu podporuje a při
  přerušení spojení sám zavře). Review navrhovalo `Promise.race` a `transport.close()`, jenže
  `close()` nepoolovaného SMTP transportu rozjeté spojení nezavírá (jen vyšle událost), takže by
  socket zůstal viset. `connectionTimeout`, `greetingTimeout`, `socketTimeout` a `dnsTimeout` jsou
  pryč, deadline je pokrývá. Doplňuje záznam „B06 Notifikace: implementace“.
- `requireTLS: !secure && !!user`: s přihlášením se bez TLS nic neodešle, ani když server (nebo
  útočník) STARTTLS v EHLO nenabídne. Bez `SMTP_USER` (Mailpit) zůstává prostý SMTP.
- `to` musí být jedna holá adresa (`^[^\s@,;<>"]+@[^\s@,;<>"]+$`): čárka a středník by z ní
  udělaly seznam, CR/LF hlavičku. Jinak `FAILED` s hláškou „E-mail o chybě nešel odeslat, e-mail
  autora změny není jedna platná adresa.“ a `warn` s řádkem `[EMAIL]`. Tvar `Jméno <adresa>` se
  odmítá taky, OIDC claim `email` je holá adresa.
- `NOTIFICATION_TIMEOUT_MS=0` je chyba konfigurace při startu (`AbortSignal.timeout(0)` by každou
  notifikaci okamžitě zrušil).
- `describeError` rozpozná chybu přes `util.types.isNativeError` (chyby z undici jsou pod Jestem
  z jiného realmu a `instanceof Error` na nich selhal, důvod v logu chyběl) a vypíše i
  `AggregateError.errors`.
- `oneLine` nahrazuje i `\r`, U+2028 a U+2029.
- Opravuji zmínku v záznamu „B06 Notifikace: implementace“: dev závislost `@types/nodemailer`
  odebrána, nodemailer 10 má vlastní typy.
- Testy: stub SMTP umí TLS (implicitní i STARTTLS), zpožděné odpovědi, mlčení a nekonečné řádky
  `250-` po DATA a 535 s heslem v odpovědi. Certifikát pro `localhost` generuje harness při běhu
  přes `openssl` (žádný klíč v repu, testy tedy potřebují `openssl` v PATH) a přidá ho do výchozích
  CA procesu přes `tls.setDefaultCACertificates`, notifier ho ověřuje jako skutečný server. Test
  přihlášení dřív běžel otevřeně, teď běží přes TLS (implicitní i STARTTLS) a ověřuje, že login
  přišel až po zašifrování. Žádný dřívější test nerozporoval zadání, měnil jsem jen vlastní
  testy B06 (stub místo `startSmtpStub('silent')` bere objekt voleb).
**Proč:** review B06 (doporučení převzatá jako opravy); zadání SVC-07 ani ticket
neurčují mechanismus timeoutu, TLS ani validaci příjemce.
**Stav:** čeká na potvrzení

## 2026-12-06 B03 Oprava po review kolo 2: dlouhá jména, velikost adresáře, znaky mimo XML 1.0
**Kdo:** hlavní agent (body 1-4 podle review), be-dev (provedení a podrobnosti níže)
**Rozhodnutí hlavního agenta:**
1. Jméno, jehož klíč je delší než 1000 B, se hlásí jako K6 hned při čtení, do `files`,
   `duplicates` ani dalších pravidel nejde a celé jméno se nikde nedrží. V `file` i `message` se
   hlásí zkrácená cesta. Před čtením položek se odmítne centrální adresář větší, než odpovídá
   počtu položek (V8 hashuje řetězce nad 16 383 znaků jen z délky, `Set` podle klíče byl pro
   tisíce takových jmen kvadratický: 68 MB ZIP blokoval event loop 30 s).
2. K6 odmítá vše mimo XML 1.0 Char (U+FFFE, U+FFFF, osamocené surogáty), jinak `DeleteObjects`
   v Garage vrátí MalformedXML a prototyp nejde nikdy smazat. Stejnou množinu musí odmítat úložiště
   B04 (dřív `CONTROL_CHARS` v `storage.service.ts`), proto K6 používá `hasForbiddenKeyChar`
   z `backend/src/storage/key-chars.ts` (vytváří oprava B04).
3. Test čtení komprimovaných i nekomprimovaných položek dostal stored položku.
4. Negativní testy: `.github/`, `anim.keyframes.css`, `x.pem.txt`, hranice 1000 B s `./` a `//`,
   únik popisovačů souborů.
**Podrobnosti (be-dev):**
- Mez 1000 B se dál měří na klíči (bez prázdných a `.` segmentů), `./` a `//` se nezapočítají.
  `ArchiveEntry` má nové pole `keyTooLong`; taková položka má prázdné `key` a `segments`, nese jen
  zkrácenou `path`, `size`, `decodable` a příznaky. Do součtu K2 se její velikost počítá, šifrovaná
  dlouhá položka je dál K1. K6 pro ni hlásí jen délku (dřív měla `..` přednost před délkou).
- Zkrácení: cesta, která má v UTF-8 víc než 1000 B, se ve všech chybách (K4, K5, K6) i v
  `ArchiveEntry.path` hlásí jako prvních 200 znaků a `…` (U+2026). Kratší cesty se hlásí celé.
  Konec se nikdy nedělí uprostřed páru surogátů. Zkrácený řetězec se kopíruje přes `Buffer`, prostý
  `slice` by v V8 držel celé jméno v paměti.
- Velikost adresáře: `ZipArchive.directorySize` = velikost souboru - 22 B koncového záznamu -
  komentář archivu - offset adresáře z koncového záznamu (yauzl ho drží jen jako `readEntryCursor`).
  Rozpočet `počet položek × (46 + 1000 + 2048) + 76` B: hlavička, jméno 1000 B, 2048 B na extra
  pole a komentář položky (pole Info-ZIP Unicode Path opakuje jméno, NTFS, časy, ZIP64), 76 B na
  ZIP64 koncový záznam a lokátor. Rozpočet je průměr přes položky, ne mez jedné položky. Archiv nad
  rozpočtem dostane jen K2 „Seznam souborů v archivu je příliš velký. Jména souborů smí mít nejvýš
  1000 bajtů.“ a další pravidla se nevyhodnotí. Pořadí: K1 otevření, počet položek, velikost
  adresáře, K1 čtení, ostatní pravidla.
- K2, ne K1: archiv je podle specifikace ZIP platný (jména do 64 kB jsou dovolená), portál ho
  odmítá kvůli omezení zdrojů jako u `MAX_ARCHIVE_ENTRIES`, které je také K2. Hláška K1 „není
  platný archiv ZIP“ by uživatele s takovým archivem mátla. Rozpočet je pevný (odvozený z pevné
  meze 1000 B), ne konfigurace. Poškozený offset adresáře u velkého souboru tak může dát K2 místo
  K1; u malého souboru je to dál K1 (test „K1: poškozený centrální adresář“).
- Znaky: K6 hlásí C0 a DEL jako dosud („obsahuje řídicí znak“), ostatní znaky z
  `hasForbiddenKeyChar` (U+FFFE, U+FFFF, surogáty) hláškou „Cesta `<cesta>` obsahuje nepovolený
  znak.“. Kontroluje se klíč, ten obsahuje všechny znaky jména kromě oddělovačů. Osamocený surogát
  z archivu reálně nepřijde: UTF-8 `ED A0 80` yauzl dekóduje jako U+FFFD, které XML unese (test).
- Upravené testy z kola 1 (pokyn hlavního agenta, bod 1): „K6: cesta s 1000 B UTF-8 projde, 1001 B
  ne“, „K6: délka se měří v bajtech UTF-8“ a „K6: dlouhá cesta složená z mnoha složek“ čekají
  zkrácenou cestu (`tooLong` volá `tooLongError`). Test čtení stored i deflate položek ověřuje navíc
  `deflated` u každé položky.
- Harness: `ZipContent` `{ data, mode?, level?: 0 }` (stored položka), `patchEntry` `rename` přijme
  i `Buffer` (surové bajty), nový `withComment`.
- Měření (sestavený `dist`, skripty reviewera, Node 24): všechny archivy z `big/` (68 MB se 4000 jmény
  po 17 000 znacích, 321 MB, 459 MB, 984 MB) dostanou K2 za 2-6 ms, RSS do 93 MB. Nejhorší případy
  v rozpočtu (20 000 položek, adresář kolem 60 MB): 3500 jmen po 17 000 znacích 2,2 s, 19 999 jmen
  po 3000 B 2,3 s, 900 jmen po 65 000 B 2,0 s, 19 999 jmen s `./` vycpávkou 2,8 s; nejdelší blokování
  event loopu 4 ms, špičkové RSS do 156 MB, žádný únik popisovače. Čas je asynchronní čtení 20 000
  položek (běžný archiv s 20 000 krátkými jmény trvá 1,4 s), ne práce se jmény.
- Známé chování, nemění se: archiv, jehož koncový záznam uvádí méně položek, než adresář obsahuje,
  se čte jen do uvedeného počtu. Když B07 rozbaluje přes stejné `readEntries`, zbylé položky
  nevidí kontrola ani rozbalení, takže se nic neuloží bez kontroly. B07 nesmí číst adresář jinak.
**Proč:** review kolo 2 (VRACENO), bez úpravy šlo jedním nahráním zablokovat nebo shodit portál
a nahrát prototyp, který nejde smazat.
**Stav:** čeká na potvrzení

## 2026-12-06 F05 Implementace historie nasazení a doplňků z review F04
**Kdo:** fe-dev (implementace F05)
**Rozhodnutí:**
- Testy F05 prošly beze změny. Testy F04 jsem neměnil, jen doplnil nové (viz níže).
- Filtr je řádek čtyř polí s popiskem nad polem (Měsíc 180 px, Od a Do 160 px, Subdoména 260 px).
  Rychlá volba nabízí aktuální a 23 předchozích měsíců („Listopad 2026“, velké počáteční písmeno
  jako u popisku volby), starší období jde přes Od a Do. Volba „Vlastní období“ je `disabled`:
  Měsíc se odvozuje z Od a Do (období přesně na celý měsíc ukáže ten měsíc), takže stav je jen
  období a subdoména a volba vlastního období by nic neudělala.
- Prázdné Od nebo Do znamená období bez té hranice (parametr se nepošle, kontrakt to dovoluje).
  Testy to neurčují; chyba by stejně jen omezila, co se dá vyhledat.
- Obrácené období: obě pole `aria-invalid`, popis z jedné věty pod řádkem filtru („Začátek
  období je po jeho konci.“, `aria-describedby` u obou), dotaz se neodešle a souhrn ani tabulka
  se neukážou. Kalendář prohlížeče obrácené období nedovolí (`min`/`max`).
- `from` a `to` jdou jako `toISOString()` (UTC, bez `+`) a dotaz se skládá přes `URLSearchParams`.
  Hranice dne počítá `setFullYear` s posunem o kalendářní den (přechod času), ne `+24 h`.
- Při změně filtru zůstane předchozí výsledek (`keepPreviousData`) ztlumený na 50 % s `aria-busy`,
  tabulka neproblikne. „Načítání…“ jen při prvním načtení. Klíč `['history', dotaz]`, subdomény
  `['history-subdomains']`.
- Souhrn nad tabulkou, 14 px, váha 500; část s neúspěšnými v `error`, při nule v `inkMuted`.
  Čísla nejsou v mono: nejsou údajem ze seznamu v designu a souhrn se čte jako věta.
- Tabulka je `HistoryTable` s `showSubdomain`, nadpis stránky ji pojmenuje (`PageTitle` dostal
  `id`). Subdoména prostý text v mono se zalomením kdekoli (63 znaků při 1024 px se vejde, snímek).
- Prázdné období: „Ve zvoleném období nejsou žádné záznamy.“ a nulový souhrn nad ní.
- Doplňky z review F04:
  - Fokus: obal průběhu a hlášky v detailu má `tabIndex=-1` a dostane fokus při každém spuštění
    akce (stisknuté tlačítko se zakáže nebo zmizí). Obrys fokusu `focusRing` z tématu (nově
    exportovaný). V `DeployProgress` je věta výsledku a chyba v `aria-live="polite"`
    `aria-atomic`, ne `role="status"`: role `status` na stránce už nese načítání a potvrzení
    smazání, a test „USPECH přejde na seznam“ by našel větu „Prototyp smazán“ z detailu, který
    se po změně cesty ještě nestihl odpojit. Log kroků v živé oblasti není, čtečka by ho četla
    celý. Ohlášení výsledku se týká i nahrání (F03).
  - Hláška o smazání: seznam si ji při připojení uloží do stavu a stav historie hned smaže
    (`navigate('.', { replace: true, state: null })`).
  - Po chybě akce (`onError`) se `['prototypes']` zneplatní a mutace na nová data počká jako
    u úspěchu.
  - Nové testy v `PrototypeDetailPage.test.tsx`: fokus a živá oblast po návratu, smazání a chybě,
    nové načtení po 409 a 500, hláška jen jednou (Zpět), okamžité odebrání ze seznamu, detail
    smazaného ne z mezipaměti, čas druhé akce od nuly, fokus na „Zrušit“, neaktivní simulace,
    barva výsledku v historii, úvodní věta chyby. Každý jsem ověřil ručně vloženou mutací
    (odebrání `key`, `autoFocus`, `disabled`, filtru cache, `removeQueries`, `onError`, efektu
    fokusu, smazání stavu, `useState` hlášky, `aria-live`, záměna barvy a věty); všechny padly.
**Proč:** ticket a design určují obsah filtru a souhrnu, ne ovládání, chování prázdných polí,
přechod mezi výsledky ani způsob ohlášení výsledku.
**Alternativy:** prázdné pole jako chyba (zbytečně brání „vše do 10. 11.“); `role="status"` na celé
oblasti výsledku (čtečka by četla log kroků); fokus až po výsledku (během požadavku by fokus byl
na `body`).
**Stav:** čeká na potvrzení

## 2026-12-06 B04 Oprava po review kolo 1: uvolnění S3, timeouty, klíče
**Kdo:** be-dev (oprava B04 po review), rozhodnutí 1 až 7 určil hlavní agent podle review
**Rozhodnutí:**
1. Obsluha (`PrototypeSite.send`) tělo z S3 vždy buď předá `pipeline` do odpovědi, nebo zničí:
   návštěvník odešel během dotazu (`res.destroyed`), `HEAD`, výjimka z `writeHead`. Dřív
   `pipeline` do zavřené odpovědi vyhodil `ERR_STREAM_UNABLE_TO_PIPE`, tělo zůstalo otevřené a
   držel se jeho socket, po 50 přerušených požadavcích visela obsluha i zápis. Odchod návštěvníka se
   neloguje (ani během přenosu, `pipeline` jen zavře oba proudy). Test: `READ_MAX_SOCKETS + 20`
   přerušených požadavků, pak `GET` do 5 s `200` a v logu žádný `error`. Aby klient odešel
   deterministicky v době, kdy čtení drží socket, test obaluje skutečné `storage.read` čekáním na
   zavření všech spojení (nic nemockuje, jen zdržuje).
2. Dva klienti S3. `s3` pro zápis a mazání: `connectionTimeout` = `S3_CONNECTION_TIMEOUT_MS`
   (výchozí 5000) a `socketTimeout` (nečinnost socketu) = `S3_REQUEST_TIMEOUT_MS` (výchozí 30000),
   výchozích 50 soketů. `reader` jen pro `read` (obsluha): stejný `connectionTimeout`,
   `requestTimeout` = `S3_REQUEST_TIMEOUT_MS` s `throwOnRequestTimeout` (limit do příchodu
   odpovědi, včetně čekání na volný socket) a `maxSockets` = `READ_MAX_SOCKETS` = 200. Proč odlišně:
   `@smithy/node-http-handler` 4.x má `requestTimeout` jako celkový limit do odpovědi (bez
   `throwOnRequestTimeout` jen varuje) a `socketTimeout` jako limit nečinnosti. Celkový limit by u
   zápisu useknul velký soubor, nečinnost u čtení by useknula stahování, které prohlížeč pozastavil
   (video). Proč oddělený čtecí klient: pomalí návštěvníci drží socket po celou dobu stahování,
   ve sdíleném fondu by zablokovali nasazení i smazání. Test: 200 otevřených čtení, zápis a mazání
   projdou do 5 s. Hodnoty jsou v `AppConfig.s3` a `.env.example`, 0 = bez limitu (chování SDK).
   `connectionTimeout` se testuje jen načtením konfigurace, nepřijaté spojení (zahozený SYN) lokálně
   přenositelně nenasimuluji. Ručně ověřeno: S3, které neodpovídá, dá obsluze `500` po 3 pokusech
   SDK (limit 1,5 s, odpověď za 4,6 s). Proudový zápis SDK po chybě neopakuje.
3. `put` po skončení (úspěch i chyba) proud souboru zničí a posluchač `error` nechá (`on`, ne
   `once`, a bez `off`). S3 může odpovědět dřív, než zdroj skončí (víc bajtů než `size`), pozdní
   chyba proudu by bez posluchače shodila proces.
4. `writtenKeys` obsahuje i klíč, jehož zápis selhal: S3 ho mohlo uložit před chybou a úklid
   SVC-06 ho musí smazat. Klíč se přidá těsně před `put`, neplatná cesta do seznamu nepřijde.
   **Změněný test:** `storage-service.int-spec.ts` „selhání proudu souboru“ dřív čekal
   `writtenKeys` bez rozepsaného souboru, teď s ním (a navíc `cause` = původní chyba proudu).
   Zadání SVC-06 říká jen „smaže soubory nahrané v rámci operace“; rozepsaný soubor do operace patří.
   Smazání neexistujícího klíče nevadí (test „neexistující klíč nevadí“).
5. Zakázané znaky klíče jsou v `src/storage/key-chars.ts` (`hasForbiddenKeyChar`): U+0000-U+001F,
   U+007F a vše mimo XML 1.0 Char (osamocené surrogáty, U+FFFE, U+FFFF). Ověřeno proti Garage:
   `PutObject` takový klíč uloží, `DeleteObjects` s ním selže celé (`MalformedXML`), `DeleteObject`
   po jednom ho smaže. Používá ho `isSafePath` (zápis, čtení, `deleteKeys`) i `deletePrefix` (maže
   takové klíče po jednom). Pro K6 v B03 je export připravený, zapojení je na B03.
6. Doplněné testy proti přeživším mutacím: zakázané znaky v cestě `writeFiles` (včetně emoji, které
   projít musí), `Errors` z `DeleteObjects`, mazání klíčů se zakázanými znaky po jednom, zavření
   proudu při neplatné cestě a při selhání S3, `cause` je původní chyba proudu, už zavřený proud
   odmítne hned. Garage vrátit `Errors` ani mlčet neumí, proto pro to (a pro timeouty) slouží stub
   HTTP server `test/harness/s3-stub.ts`, ostatní testy dál běží proti Garage.
7. Poznámky bez změny kódu: obsluha posílá u textových typů `charset=utf-8` z `mime-types` a ten
   má přednost před `<meta charset>`, HTML ve windows-1250 se tedy zobrazí rozbitě; ponecháváme,
   prototypy jsou téměř vždy UTF-8. `FaultService` drží registrace v paměti procesu, simulace
   (`serving` 500 z kontroly dostupnosti) funguje jen s jedinou replikou, D01 proto musí mít
   `replicas: 1`.
**Proč:** blokující nález review (vyčerpání soketů přerušenými požadavky) a navazující nálezy,
rozhodnutí hlavního agenta.
**Alternativy:** jeden klient s vyšším `maxSockets` (pomalí návštěvníci by stejně mohli vyčerpat
fond pro zápis); `requestTimeout` i pro zápis (useknul by velké soubory); vlastní
`NodeHttpHandler` (import tranzitivního balíčku, totéž umí objekt voleb `requestHandler`).
**Stav:** čeká na potvrzení

## 2026-12-06 F05a Doladění historie a hlášky o smazání po review F05
**Kdo:** fe-dev (doladění F05a)
**Rozhodnutí:**
- **Oprava záznamu „F05 Implementace historie nasazení a doplňků z review F04“:** tvrzení, že mutace
  `useState` hlášky padla, neplatí. Test „hláška zůstane vidět“ kontroloval hlášku hned po smazání
  stavu routeru, dřív než React překreslil, takže přímé čtení `location.state` prošlo. **Změněný
  test:** po smazání stavu počká 50 ms v `act` a teprve pak hlášku hledá; s mutací teď padá.
- Hláška „Prototyp X byl smazán.“ má `tabIndex=-1` a při připojení seznamu dostane fokus (ref a
  efekt jen při připojení, ne inline callback ref: ten React 19 volá při každém překreslení a
  bral by fokus zpět, test „hláška si fokus nevezme zpět“). Obrys `focusRing` jen přes
  `:focus-visible`, stejně jako oblast výsledku v detailu: po smazání z klávesnice je vidět,
  po kliknutí myší ho Chromium neukáže a čtečka hlášku stejně přečte.
- Rok pod 1000 v poli data je rozepsaný (`isUnfinished` v `history/period.ts`): Chromium posílá
  hodnotu po každé číslici roku (ověřeno v Chromiu: `0002`, `0020`, `0202`, `2026`). Stránka drží
  vedle hodnot polí i poslední období bez rozepsaného roku a ptá se podle něj; chyba obráceného
  období se při rozepsaném roku neukáže. Když uživatel nechá rok rozepsaný, zůstane předchozí
  výsledek bez upozornění; rok před 1000 v historii portálu nedává smysl.
- `setFullYear` v `midnight` zůstává, i když stránka rok pod 1000 už neposílá; `periodQuery` je
  obecná funkce a hlídá ji jednotkový test (`period.test.ts`, rok 50).
- Nové testy proti přeživším mutacím (každý ověřen vložením mutace a vrácením): `keepPreviousData`,
  `min`/`max` polí data, barva části „neúspěšných“ (chyba i nula), `new Date(y, m, d)` místo
  `setFullYear`, dotaz i chyba při rozepsaném roku, hranice 1000, fokus na hlášce.
**Proč:** doporučení review F05.
**Alternativy:** debounce polí data (zdrží i dopsané datum a rok 0202 by po pauze stejně odešel);
fokus na nadpis stránky (čtečka by hlášku o smazání nepřečetla); obrys fokusu vždy (`:focus`),
po kliknutí myší by rámoval hlášku bez důvodu.
**Stav:** čeká na potvrzení

## 2026-12-06 B04a Doladění obsluhy a čtení z S3 po review B04 kolo 2
**Kdo:** be-dev (doladění B04a), body 1 až 4 určil hlavní agent podle review kolo 2
**Rozhodnutí:**
1. **Oprava záznamu „B04 Oprava po review kolo 1“, bod 2:** tvrzení, že oddělený čtecí klient
   chrání nasazení a smazání před pomalými návštěvníky, platí jen pro fond soketů v aplikaci.
   Review kolo 2 změřilo, že asi 170 spojení, která nečtou, zahltí samotnou Garage, a pak neprojde
   ani zápis. Riziko je přijaté (školní prototyp, jedna replika), plná ochrana je limit spojení
   a rychlosti na Gateway, patří do runbooku D01. Oddělený fond zůstává: brání aspoň tomu, aby
   čtení obsadila sokety zápisu v aplikaci.
2. Obsluha omezuje nečinnost odpovědi: `res.setTimeout(SERVING_IDLE_TIMEOUT_MS)` a po vypršení
   `res.destroy()`, `pipeline` pak zavře i tělo z S3. Nová proměnná `SERVING_IDLE_TIMEOUT_MS`
   (`AppConfig.servingIdleTimeoutMs`), výchozí 60000, 0 = bez limitu (chování Node, stejně jako
   timeouty S3). Limit je na nečinnost socketu, ne na celou dobu: pomalé stahování s pauzami
   kratšími než limit doběhne. Nastavuje se jen pro `GET` těsně před `pipeline`, čekání na databázi
   a S3 hlídá `S3_REQUEST_TIMEOUT_MS`. Node po dokončení odpovědi nastaví na keep-alive socketu
   vlastní `keepAliveTimeout`, limit se na další požadavek nepřenese. Testy (`serving.int-spec.ts`,
   „review B04 kolo 2“): klient, který nečte (32 MB soubor, víc než pojmou buffery loopbacku),
   má spojení zavřené do 5 s při limitu 300 ms a tělo z S3 zničené; pomalé čtení s pauzami
   150 ms při limitu 300 ms dostane celé tělo; výchozí a nastavená hodnota.
3. Čtecí klient S3 má `maxAttempts: 1`: SDK jinak opakuje i `TimeoutError` a návštěvník při
   výpadku S3 čekal třikrát `S3_REQUEST_TIMEOUT_MS` (naměřeno 978 ms při limitu 300 ms). Zápis
   a mazání dál opakují podle SDK (do 3 pokusů, proudový zápis ne). Komentář v `.env.example`
   upraven. Test (`storage-unreliable-s3.int-spec.ts`): S3, které neodpovídá, dostane jediný
   požadavek a `read` selže do 600 ms při limitu 300 ms.
4. Nové testy proti přeživším mutacím review: `HEAD` neobsadí čtecí fond (`READ_MAX_SOCKETS + 20`
   požadavků `HEAD` na 32 MB soubor za sebou, pak `GET` do 5 s `200`), odchod návštěvníka po
   prvním bloku těla zavře tělo z S3 (test čte skutečné `storage.read` přes `spyOn`, nic
   nemockuje). Ověřeno mutacemi v kopii repa, všechny padly: `piped = true` ve větvi `HEAD`,
   `pipeline` -> `.pipe`, bez `res.setTimeout`, celkový `setTimeout` místo nečinnosti, timeout
   bez `destroy`, čtecí klient bez `maxAttempts: 1`, výchozí `SERVING_IDLE_TIMEOUT_MS` 0.
**Proč:** doporučení review B04 kolo 2.
**Alternativy:** `server.timeout` pro celý server (platil by i pro portál a dlouhé nahrávání
archivu); celkový limit doby odpovědi (useknul by velké soubory na pomalé lince); u obsluhy
opakovat jen chyby spojení (návštěvník by při výpadku S3 stejně čekal víc limitů).
**Stav:** čeká na potvrzení

## 2026-12-06 B07 Testy nasazení: chování, které zadání ani kontrakt neurčují
**Kdo:** be-dev (testy B07)
**Rozhodnutí:**
- Testy: `test/deploy-new-prototype.int-spec.ts`, `test/deploy-new-version.int-spec.ts` (HTTP, přihlášený
  uživatel, skutečný Postgres, Garage, Mailpit, test dostupnosti proti testovací aplikaci, Slack stub),
  `test/checks-archive-b07.int-spec.ts` (převzaté nálezy B03), `test/api-read-history-b07.int-spec.ts`.
  Harness: `test/harness/deploy.ts` (`startDeployApp`, `uploadNew`, `uploadVersion`, `FLOW`, `snapshot`,
  `watchDir`, `startHttpStub`), `test/harness/zip-raw.ts` (ZIP s opakovanými extra poli a komentáři
  položek). Typy `DeployResult`, `Step`, `StepName`, `Simulate` doplněné do `src/api/api.types.ts`
  podle `api.md`.
- Kroky v `DeployResult.steps`: úspěch = kontrola, uložení, test dostupnosti, historie, Slack.
  Nedostupnost = kontrola, uložení, test `CHYBA`, obnovení, e-mail. Selhání zápisu = kontrola,
  uložení `CHYBA`, obnovení, e-mail; kroku testu dostupnosti v odpovědi není (SVC-05 se nevolá).
  Selhání obnovení = krok obnovení `CHYBA`, e-mail se pošle. Selhání Slacku = krok Slacku `CHYBA`,
  výsledek `USPECH`. Selhání zápisu historie = krok historie `CHYBA`, `warnings` přesně
  `['Záznam v historii se nepodařilo zapsat.']`, Slack se pošle. Každý krok `CHYBA` má neprázdný `detail`.
- `NEUSPECH` nového prototypu: `url: null`, `currentVersionNumber: null`, `versionNumber: 1`. `NEUSPECH`
  nové verze: `url` prototypu, `currentVersionNumber` předchozí verze, `versionNumber` neúspěšné verze
  (jako fixtures FE). `posledni_cislo_verze` po neúspěchu zůstává zvýšené.
- Text chyby: u nedostupnosti obsahuje `DeployResult.error` i záznam historie `HTTP <stav>` (jako
  fixtures FE „Prototyp na subdoméně neodpověděl (HTTP 500).“), u chyby zápisu záznam historie
  zmiňuje úložiště, uložení nebo zápis. E-mail (SVC-07) obsahuje přesně text chyby ze záznamu
  historie. Při selhání SVC-06 obsahuje `error` i záznam historie zmínku o obnovení (`/obnov/i`)
  a chyba se zaloguje na úrovni `error`. Hlášky pro uživatele jsou česky (AK-24, test hledá
  diakritiku a technická slova jako `Simulated`, `ECONN`).
- SVC-06 nové verze nejdřív vrátí aktuální verzi na předchozí a pak maže soubory: když mazání
  selže (test registruje `FaultService` `delete`), návštěvník dál dostává předchozí verzi.
- SVC-05 čte `availabilityCheckBaseUrl` i `availabilityTimeoutMs` z `APP_CONFIG` při každém testu,
  ne při startu (harness adresu nastavuje až po `listen`, testy je mění za běhu). Test projde jen
  při 200 a těle shodném s `index.html` nové verze; jiný stav, jiné tělo, timeout a chyba spojení
  jsou nedostupnost. Veřejnou adresu v těchto testech zastupuje HTTP stub (vnější svět).
- Validace mimo kontrolu, vždy `400 {message}` česky a nic se neuloží: popis nad 500 znaků po
  převodu `\r\n` (hláška obsahuje „500“), chybějící soubor `archive`, neznámá hodnota `simulate`,
  `CHYBA_MAZANI` u nahrání, jakékoli `simulate` bez `DEMO_FAULTS=true` (obě nahrání). Prázdná
  subdoména je S1 v `422` (S1 chce 1-63 znaků). Chybějící popis se uloží jako `null`. Pole
  `subdomain` u nové verze se ignoruje (Q-B07-2).
- Nová verze: neexistující, smazaný prototyp i neplatné UUID = `404 {"message": "Prototyp neexistuje."}`
  před kontrolou archivu, subdoména se nekontroluje (S3 by hlásil vlastní prototyp). Nedostupná
  databáze při hledání prototypu = stejná `503` jako při kontrole.
- Souběh dvou nových prototypů se stejnou subdoménou: jeden `200 USPECH`, druhý `422 {errors: [S3]}`
  i tehdy, když kontrolou prošel a selhal až na unikátním indexu; do historie jen úspěch, v bucketu
  jen objekty vítěze.
- Upload: nová proměnná `TMP_DIR` (výchozí `os.tmpdir()`, implementace ji doplní do `AppConfig`,
  `loadConfig` a `.env.example`), multer na disk s limitem `MAX_ARCHIVE_BYTES + 1`. Na požadavek
  vznikne v `TMP_DIR` právě jeden soubor (nic se nerozbaluje na disk) a po odpovědi je adresář
  prázdný při každém výsledku včetně 400, 401, 422 a 503 (kontroluje `afterEach`). Archiv nad limitem
  dá K2 spolu s chybami subdomény.
- NFR-02 (AK-25): aplikace běží s `KUBERNETES_SERVICE_HOST` a `KUBERNETES_SERVICE_PORT` na HTTP stub
  jako v podu, po nasazení na stub nepřijde žádný požadavek.
- Selhání SVC-08 simuluje test triggerem `BEFORE INSERT` na `HistoryEntry` ve skutečné databázi
  běhu (po testu se smaže), ne mockem klienta.
- `emptyTestBucket` maže klíče se zakázaným znakem po jednom (`DeleteObject`), ostatní dávkou:
  jinak by klíč, který zapíše chybná implementace, shodil úklid všech dalších testů i globalTeardown
  (ověřeno, Garage vrátí `MalformedXML`). Nový test v `harness.int-spec.ts`.
**Proč:** zadání určuje tok BPMN a výsledky AK, ne tvar kroků při chybách, texty, pořadí validací
ani mechanismus dočasného souboru; FE fixtures (F03, F04) už tvar odpovědí předpokládají.
**Stav:** čeká na potvrzení

## 2026-12-06 B07 Převzaté nálezy review B03 kolo 3: limit chyb, pole 0x7075, mez klíče 400 B
**Kdo:** be-dev (testy B07)
**Rozhodnutí:**
- **Limit chyb (FR-07 vs NFR-04):** odpověď 422 nese nejvýš 100 chyb v obvyklém pořadí (subdoména,
  pak archiv podle pravidla a cesty) a za nimi jednu souhrnnou `{ rule, file: null, message }`.
  `message` je „… a další 1 chyba.“, „… a další N chyby.“ (2-4), jinak „… a dalších N chyb.“, číslo
  přes `Intl.NumberFormat('cs-CZ')`. `rule` je pravidlo, kterého je mezi vynechanými chybami nejvíc,
  při shodě dřívější v pořadí K1-K6. Přesně 100 chyb = bez souhrnu. FR-07 chce všechny chyby
  najednou, omezení je kvůli NFR-04: archiv z review (19 999 jmen s řídicím znakem) dal 69 996 chyb
  a proces přes 1 GB RSS.
- Kontrola sama počet omezí při sběru, desítky tisíc objektů nedrží: navrhované rozhraní
  `ArchiveChecker.check(path, maxErrors = 100)`, nejvýš `maxErrors` chyb a souhrn; B07 volá
  `check(path, 100 - chybySubdomény.length)`, takže souhrn počítá jen chyby archivu. Testy volají
  `check(path)` s výchozí hodnotou a odpověď 422 přes HTTP (S1 + 150 x K4 = S1, 99 x K4, souhrn K4
  „… a dalších 51 chyb.“).
- Jméno položky se dekóduje jen z prvního extra pole 0x7075 (Info-ZIP Unicode Path): když jeho CRC
  nebo verze nesedí, platí jméno z hlavičky a další pole 0x7075 se nečtou. Jiná pole před ním
  nevadí. Implementace předá `getFileNameLowLevel` jen to první pole.
- `MAX_KEY_BYTES` = 400 (Garage s LMDB odmítá klíč nad 511 B včetně prefixu `<uuid>/v<n>/`).
  Zkrácená cesta v chybách: cesta nad 400 B UTF-8 se hlásí jako prvních 200 znaků a `…`, pár
  surogátů se nerozdělí (emoji začínající na 200. pozici se vynechá celé). Rozpočet adresáře
  `n × (46 + 400 + 2048) + 76` B, hranice včetně (přesně na rozpočtu projde, o bajt víc ne).
- Nová hláška K2 rozpočtu adresáře: „Seznam souborů v archivu je příliš velký: jména souborů smí mít
  nejvýš 400 bajtů a komentáře a doplňující pole položek nejvýš 2048 bajtů.“ (bod 6 review).
- `ZipArchive.open` odmítne výjimkou se slovem `readEntryCursor`, když interní `readEntryCursor`
  yauzl není číslo (archiv zavře). `ArchiveChecker.check` ji propustí jako chybu serveru, ne K1:
  archiv za to nemůže, jde o nekompatibilní verzi yauzl. Test podstrčí hodnotu přes `jest.spyOn`
  na `openPromise` skutečného modulu.
- **Změněné testy B03** v `checks-archive.int-spec.ts` (mez 1000 B -> 400 B a limit chyb podle
  ticketu B07, sekce „Převzato z review B03 kolo 3“): `tooLongError` hlásí „delší než 400 bajtů“;
  „K6: cesta s 400 B UTF-8 projde, 401 B ne“, „K6: délka se měří v bajtech UTF-8“ (198 x `č`),
  „K6: jméno delší než 400 B…“, „K6: hranice 400 B se počítá z klíče“ (klíč 400 B), „K2: položky
  s 400 B jmény…“ a hláška rozpočtu v testu „K2: archiv se třemi položkami…“ podle nové meze;
  „K6: tisíce jmen po 17 000 znacích“ má 2000 dlouhých jmen místo 2500 (s mezí 400 B by 2500 jmen
  překročilo rozpočet adresáře a test by ověřoval K2) a čeká 100 chyb a souhrn „… a dalších 1 900 chyb.“.
**Proč:** ticket B07 převzal nálezy review B03 kolo 3 jako povinné; přesné texty, pravidlo souhrnu
a chování při chybě yauzl zadání neurčuje.
**Alternativy:** limit jen v B07 při skládání odpovědi (kontrola by dál držela 70 000 objektů);
souhrn s pravidlem převažujícím mezi všemi chybami (neříká nic o tom, co chybí); pevný text
„dalších N chyb“ bez tvarů (gramaticky špatně pro 1 až 4).
**Stav:** čeká na potvrzení

## 2026-12-06 B07 Rozhraní DeployService pro B08 a B09
**Kdo:** be-dev (testy B07)
**Rozhodnutí:** návrh, implementace B07 ho vytvoří, B08 a B09 doplní své metody.
```ts
// src/deploy/
interface DeployInput { user: SessionUser; simulate: Simulate | null }   // ověřené v kontroleru
interface UploadInput extends DeployInput {
  archivePath: string;          // dočasný soubor z multeru, maže ho kontroler ve finally
  description: string | null;   // po převodu \r\n -> \n, nejvýš 500 znaků
}
class CheckFailedException extends HttpException            // 422 { errors: CheckError[] }
@Injectable() class DeployService {
  createPrototype(subdomain: string, input: UploadInput): Promise<DeployResult>          // B07, UC-01
  uploadVersion(prototypeId: string, input: UploadInput): Promise<DeployResult>          // B07, UC-02
  setCurrentVersion(prototypeId: string, versionNumber: number, input: DeployInput): Promise<DeployResult>  // B08
  deletePrototype(prototypeId: string, input: DeployInput): Promise<DeployResult>        // B09
}
```
Sdílené části v `src/deploy/`, aby B08 a B09 neopakovaly tok BPMN:
- `StepLog` sbírá `DeployResult.steps`: `run(name, fn, detail?)` zapíše `OK`, nebo `CHYBA` s českým
  `detail` a chybu propustí; `add(name, status, detail)` pro kroky bez funkce (notifikace podle
  `NotificationResult`: `SENT`/`LOGGED` = `OK`, `FAILED` = `CHYBA`).
- `AvailabilityCheck.check(subdomain, expectedIndexSha256): Promise<{ ok: true } | { ok: false;
  error: string }>` (SVC-05). Očekávaný `index.html` jako SHA-256: B07 ho spočítá při proudovém
  zápisu, B08 přečte `index.html` vybrané verze přes `StorageService.read`; obsah se tak nikdy
  nedrží v paměti celý.
- `succeed(target, steps)`: SVC-08 (chyba = varování) a SVC-09, vrátí `DeployResult` `USPECH`.
- `fail(target, steps, error, restore: () => Promise<void>)`: SVC-06 (obnovení podle akce předá
  volající, chyba obnovení se zaloguje a připíše), záznam `NEUSPECH`, SVC-07, vrátí `NEUSPECH`.
  `target` = `{ action, prototypeId, subdomain, versionNumber, currentVersionNumber }`.
- Simulace: `FaultService.during` kolem testu dostupnosti (`serving`) a zápisu (`write`, B07 až po
  založení prototypu, B08 přes `throwIfActive`), `delete` u B09. Povolené hodnoty `simulate` podle
  akce hlídá kontroler: nahrání `NEDOSTUPNOST | CHYBA_ZAPISU`, návrat `NEDOSTUPNOST | CHYBA_ZAPISU`,
  smazání `CHYBA_MAZANI`.
- B09 nevolá `fail` (SVC-06 se u smazání nevolá, e-mail se neposílá), jen zapíše `SMAZANI` `NEUSPECH`.
**Proč:** úkol B07 (návrh pro B08 a B09); jeden tok kroků a koncových větví pro všechny akce.
**Stav:** čeká na potvrzení

## 2026-12-06 B07 Historie: subdomény přes groupBy a roky 0-99
**Kdo:** be-dev (testy B07)
**Rozhodnutí:** test `GET /api/history/subdomains` špehuje `historyEntry` skutečného klienta
(`jest.spyOn` na delegátu `PrismaClient` z aplikace, ten je jedna instance): musí se volat `groupBy`
s `by: ['subdomain']` a nikdy `findMany`. Zpětná kontrola data přes `setUTCFullYear`: `from=0020-01-01T00:00:00.000Z`
a `to=0099-12-31T23:59:59+01:00` jsou platné (`200`), neexistující den `0021-02-29` dál `400`.
**Stav:** čeká na potvrzení

## 2026-12-06 B09 Testy smazání: chování, které zadání ani kontrakt neurčují
**Kdo:** be-dev (testy B09)
**Rozhodnutí:**
- Testy: `backend/test/delete-prototype.int-spec.ts` (HTTP, skutečný Postgres, Garage, Mailpit, Slack
  stub). Pomůcky v novém `backend/test/harness/deletion.ts` (`deletePrototype`, `DELETE_FLOW`,
  `STEP_DELETE`, `expectNoEmail`, `expectCzechSentence`), harness B07 se nemění.
- Úspěch: `DeployResult` `{ outcome: 'USPECH', action: 'SMAZANI', url: null, versionNumber: null,
  currentVersionNumber: null, error: null, warnings: [] }`, kroky „Smazat prototyp a uvolnit
  subdoménu“, „Zapsat změnu do historie nasazení“, „Odeslat notifikaci do Slacku“, vše `OK`.
- Selhání úložiště: `200`, `NEUSPECH`, `url` prototypu (zůstal aktivní, jako fixture FE
  `deleteFailed`, Q-B09-1), `currentVersionNumber` dosavadní aktuální verze, `versionNumber: null`,
  `error` česká věta, jediný krok „Smazat prototyp a uvolnit subdoménu“ `CHYBA` s `detail`. Záznam
  `SMAZANI` `NEUSPECH` patří k chybové větvi SVC-04, ne k SVC-08, proto krok historie v odpovědi
  není. E-mail se nepošle: ticket to říká výslovně, SVC-07 následuje jen po SVC-06 a FR-15 mluví
  o testu dostupnosti. Slack také ne.
- Simulace: `CHYBA_MAZANI` registruje `FaultService` `delete` jen na dobu požadavku. Test ověřuje
  i chybu úložiště registrovanou zvenku (`FaultService.during`) bez `simulate`.
- `400 {message}` česky pro `simulate` `NEDOSTUPNOST`, `CHYBA_ZAPISU`, neznámou hodnotu a pro
  jakékoli `simulate` bez `DEMO_FAULTS=true`; nic se nezmění. `404 {"message": "Prototyp neexistuje."}`
  pro neexistující, neplatné UUID, smazaný prototyp i pro druhé smazání téhož prototypu.
- Selhání SVC-08 po úspěšném smazání: `USPECH`, `warnings` přesně `['Záznam v historii se
  nepodařilo zapsat.']`, krok historie `CHYBA`, Slack se pošle (jako B07, trigger `b09_fail_history`).
- NFR-05: `PATCH`, `PUT` i `DELETE` na `/api/history/:id` vrací `404` nebo `405` a záznam se nezmění.
- Slack u smazání: jedna zpráva se subdoménou a jménem mazajícího (ne zakladatele), bez `http(s)://`
  a bez hostitele prototypu.
- Více než 1000 objektů: 1203 klíčů s mezerou a diakritikou v cestě, po smazání prefix prázdný,
  objekty jiného prototypu zůstanou.
- Souběh: dvě souběžná smazání = jedno `200 USPECH`, druhé `404`, jeden záznam `SMAZANI` a jedna
  zpráva do Slacku. Smazání a nová verze se testují deterministicky přes `jest.spyOn` na skutečném
  `StorageService` (volání proběhne beze změny, jen se zdrží): (a) smazání přijde během
  `writeFiles` nové verze, (b) nová verze přijde hned po `deletePrefix`. Ve variantě (b) bez
  zámku by nová verze stihla zapsat soubory i projít testem dostupnosti a po smazání by v bucketu
  zůstaly. Test čeká na druhý požadavek nejvýš 3 s, aby implementace se zámkem nezamrzla. Po obou
  požadavcích: smazání `200 USPECH`, prototyp `SMAZANY`, prefix `<id>/` prázdný, subdoména `404`,
  nová verze `200` nebo `404` (Q-B09-2). Test tím předpokládá, že B09 maže soubory přes
  `deletePrefix` a B07 zapisuje přes `writeFiles` (rozhraní B04).
- Neověřuje se `currentVersionId` smazaného prototypu: SVC-04 ho nezmiňuje, obsluha bere jen `AKTIVNI`.
**Proč:** zadání určuje výsledek AK-15 a AK-26 a tok BPMN, ne tvar odpovědi při chybě, kroky,
validaci `simulate` ani souběh; FE fixtures F04 tvar odpovědí už předpokládají.
**Stav:** čeká na potvrzení

## 2026-12-06 B08 Testy návratu na verzi: chování, které zadání ani kontrakt neurčují
**Kdo:** be-dev (testy B08)
**Rozhodnutí:**
- Testy: `test/rollback-version.int-spec.ts` (HTTP, skutečný Postgres, Garage, Mailpit, test
  dostupnosti proti testovací aplikaci, Slack stub). Harness `test/harness/rollback.ts`:
  `setCurrentVersion` (JSON s `X-Portal-Request`), `ROLLBACK_FLOW`, `SET_STEP`, `deployVersions`,
  `expectUserMessage`, `expectCzechSentence` (kopie z testu B07, ze spec souboru nejde importovat).
- Tři verze se zakládají přes endpointy B07 (ticket), nahrává je `jnovak`, návrat dělá `pdvorak`.
  `deployVersions` při neúspěchu přípravy vyhodí chybu s odpovědí B07, aby se nečetla jako chyba B08.
  Dokud B07 neběží, padají tak všechny testy B08 na přípravě. Důvody pádu jsem ověřil dočasnou
  přípravou přes `seedPrototype` (vrácena): 47 testů padá na chybějící route, 401 a 403 procházejí.
- Kroky (`StepName` přesně podle BPMN, bez kontroly archivu): úspěch = Nastavit vybranou verzi,
  Otestovat dostupnost, Zapsat do historie, Odeslat do Slacku. Nedostupnost = Nastavit `OK`, test
  `CHYBA`, Obnovit, E-mail. `CHYBA_ZAPISU` = Nastavit `CHYBA`, Obnovit, E-mail; SVC-05 se nevolá
  (stub veřejné adresy nedostane žádný požadavek). Selhání Slacku, historie a e-mailu jako u B07.
- `NEUSPECH`: `versionNumber` vybraná verze, `currentVersionNumber` původní (3), `url` prototypu,
  `error` česká věta, u nedostupnosti s `HTTP 500`. Záznam historie má uživatele, který návrat
  provedl, e-mail jde jemu a obsahuje text chyby ze záznamu.
- SVC-05 porovnává tělo s `index.html` vybrané verze: veřejná adresa vracející obsah dosavadní
  verze 3 je nedostupnost a aktuální zůstane 3.
- Slack: odkaz, „verze 1“, popis verze 1 (ne popis nahrazené verze) a jméno toho, kdo návrat
  provedl, ne autora verze.
- `409` (verze už je aktuální, i po předchozím návratu a i se `simulate`) a `404` (verze nikdy
  nevznikla, neúspěšná a odstraněná verze, číslo mimo rozsah sloupce `Int` 2147483648) vrací
  `{message}` bez technického textu, přesný text se neověřuje. Neexistující, neplatné i smazané id
  prototypu: `404 {"message": "Prototyp neexistuje."}` jako B05 a B07. Nic se nezmění (DB, bucket,
  Slack, e-mail, test dostupnosti se nevolá).
- `400 {message}`: `versionNumber` chybí, `null`, řetězec (`"1"`), desetinné, `0`, záporné, boolean,
  pole; `simulate` `CHYBA_MAZANI` nebo neznámá hodnota; jakékoli `simulate` bez `DEMO_FAULTS=true`.
  Platné je jen celé číslo >= 1 jako JSON number.
- Souběh: dva současné návraty na tutéž verzi = jeden `200 USPECH`, druhý `409`, v historii jeden
  návrat a jedna zpráva do Slacku. Dva současné návraty na různé verze = oba `200 USPECH`
  (návraty téhož prototypu se řadí za sebe), aktuální je verze z později zapsaného záznamu historie
  a obsluha i detail ji ukazují. Žádný návrat nesmí v testu dostupnosti vidět verzi druhého (Q-B08-1).
- Selhání SVC-08 jako v B07 triggerem `b08_fail_history` ve skutečné databázi běhu.
**Proč:** zadání určuje tok BPMN a výsledky AK-14 a AK-22, ne tvar odpovědi, validaci, texty ani souběh.
**Stav:** čeká na potvrzení

## 2026-12-06 B07 Implementace nasazení: odchylky od navrženého rozhraní a podrobnosti
**Kdo:** be-dev (implementace B07)
**Rozhodnutí:**
- Modul `src/deploy/` (`DeployModule` v `AppModule`, importuje `ChecksModule`, `StorageModule`,
  `NotificationsModule`, exportuje `DeployService`). Oproti záznamu „B07 Rozhraní DeployService pro
  B08 a B09“:
  - `UploadInput.archivePath: string | null`, `null` = archiv přesáhl limit a multer ho neuložil.
    Dočasný soubor nemaže kontroler, ale `ArchiveUploadInterceptor` (`finalize` po odpovědi
    handleru, i při výjimce), takže úklid platí pro oba endpointy bez `try/finally` v každém.
  - `StepLog` (`step-log.ts`) má `ok(name, detail?)`, `failed(name, detail)` a
    `notified(name, NotificationResult)`; `run` jsem vynechal, nic ho nepotřebovalo. Názvy kroků
    jsou v konstantě `STEP` (i `setCurrent` a `delete` pro B08 a B09).
  - `AvailabilityCheck.check(subdomain, expectedIndexSha256)` vrací `{ ok: true, detail }` nebo
    `{ ok: false, detail, error }`: `detail` jde do kroku („HTTP 200“, „HTTP 500“ jako fixtures FE),
    `error` je věta pro uživatele a historii.
  - Koncové větve jsou injektovatelná služba `DeployOutcome` (`deploy-outcome.ts`):
    `succeed(target, steps, user, description)` a `fail(target, steps, user, error, restore)`.
    `description` je popis do Slacku (u návratu popis vybrané verze). `succeed` u `SMAZANI` pošle
    zprávu se subdoménou. `DeployResult.url` je `null`, právě když `currentVersionNumber` je `null`
    (nic se neobsluhuje: neúspěšný nový prototyp, úspěšné smazání; Q-B09-1 tím platí samo).
    E-mail dostane vždy adresu prototypu (Q-B06-1).
  - Pro kontrolery B08 a B09 jsou v `deploy.controller.ts` exportované `formField(body, name)`
    a `parseSimulate(value, allowed, config)` (400 bez `DEMO_FAULTS`, 400 pro hodnotu mimo `allowed`).
- Multer je přímá závislost backendu (2.5.0, stejná verze jako v `@nestjs/platform-express`)
  a `@types/multer` vývojová. Multer 2.5 bere `limits.fileSize` jako největší povolenou velikost:
  s `MAX_ARCHIVE_BYTES + 1` se archiv o bajt větší než limit ještě uloží a kontrola dá K2 spolu
  s ostatními pravidly; větší multer usekne, smaže rozepsaný soubor a počká na konec těla, pak
  `ArchiveChecker.tooLarge()` dá K2 spolu s chybami subdomény (pole před souborem v `req.body`
  zůstanou, FE posílá soubor poslední). Poškozený multipart nebo druhý soubor = `400` „Formulář
  s archivem se nepodařilo přečíst.“, chyba disku (má `code`) zůstává `500`.
- Pořadí v nahrání: validace formuláře (`simulate`, popis, chybějící archiv) `400`, u nové verze
  hledání prototypu `404`/`503`, kontrola `422`, pak SVC-02. Pole poslané dvakrát = `400`. Prázdný popis
  = `null`.
- SVC-02: nový prototyp se zakládá až po kontrole s `lastVersionNumber: 1`, `P2002` z unikátního
  indexu = `422 [S3]`. Nová verze si číslo rezervuje atomicky (`increment` s podmínkou `AKTIVNI`,
  `P2025` = `404`) před zápisem souborů. Soubory jdou z `ZipArchive.readEntries` po jednom proudu,
  přes `Transform`, který počítá skutečně rozbalené bajty proti `MAX_ARCHIVE_BYTES` a u `index.html`
  počítá SHA-256 pro SVC-05; `size` je deklarovaná velikost položky. `Version` a přepnutí aktuální
  verze jsou jedna interaktivní transakce, která zároveň přečte dosavadní aktuální verzi pro SVC-06.
  `sizeBytes` je součet rozbalených bajtů, `fileCount` počet zapsaných klíčů.
- SVC-05 přes `node:http(s)`, ne `fetch` (ten nedovolí hlavičku Host jinou než z URL), bez keep-alive
  agenta, `AbortSignal.timeout(AVAILABILITY_TIMEOUT_MS)` na celou výměnu včetně těla, tělo se jen
  hashuje. Hlášky: „Prototyp na subdoméně neodpověděl (HTTP N).“, „... vrátil jiný obsah, než má
  index.html nasazované verze.“, „... neodpověděl do N ms.“, „... není dostupný, spojení se
  nepodařilo navázat.“; technický důvod jen do logu (`warn`).
- SVC-06 nahrání: nový prototyp `SMAZANY` s `deletedAt` a bez aktuální verze, nová verze vrátí
  ukazatel na předchozí; pak smazání záznamu `Version`, nakonec `deleteKeys` zapsaných klíčů (bez
  volání, když žádné nejsou). Zastaví se na první chybě, ta se zaloguje (`error`) a k chybě se připíše
  „Obnovení předchozího stavu se nepodařilo, stav opraví správce.“ Zápis `NEUSPECH` do historie patří
  ke kroku obnovení: když selže, krok je `CHYBA` a `warnings` nese „Záznam v historii se nepodařilo
  zapsat.“ jako u SVC-08.
- Hlášky: uložení „Archiv se nepodařilo uložit jako novou verzi.“, krok „Zápis souborů do úložiště
  selhal.“ (chyba `writeFiles`, včetně proudu archivu) nebo „Verzi se nepodařilo založit.“; krok
  uložení při úspěchu „Verze N, M souborů“ (tvary jako FE). Autor ve Slacku `name`, bez jména login.
- Limit chyb kontroly: `ErrorCollector` v `archive-checker.ts` drží nejvýš `2 × max + 100` chyb,
  pak seřadí a ořízne na `max`, zbytek jen počítá po pravidlech. `MAX_CHECK_ERRORS = 100`.
  `ZipArchive.open` vyhodí `ZipLibraryError` (kontrola ji propustí), když `readEntryCursor` není
  číslo. Tvary českého čísla v `src/common/czech.ts` (`plural`, `countNumber`).
- Sdílené: `UUID` přesunut do `api.mappers.ts`, `checkUnavailable()` (503) do `check-error.ts`,
  `subdomainTaken()` (S3) do `subdomain-checker.ts`.
- **Změněný test:** `checks-archive-b07.int-spec.ts` „19 999 jmen s řídicím znakem“ měl mez
  velikosti JSON 200 000 znaků, změněno na 400 000. JSON zapíše každý řídicí znak jako `\u0001`
  (6 znaků), 100 zobrazených cest s 290 řídicími znaky je v `file` i `message`, to je asi 360 000
  znaků. Zadání velikost odpovědi neurčuje; podstatné je omezení na 101 položek (všech 69 996 chyb
  by mělo asi 250 MB), to test ověřuje dál.
**Proč:** ticket B07 a navržené rozhraní; podrobnosti zadání neurčuje.
**Stav:** čeká na potvrzení

## 2026-12-06 B08 Implementace návratu na verzi a zámek změn prototypu
**Kdo:** be-dev (implementace B08)
**Rozhodnutí:**
- **Zámek změn téhož prototypu (Q-B08-1):** `PrototypeLock.run(prototypeId, fn)` v `src/deploy/prototype-lock.ts`,
  session advisory lock Postgresu `pg_advisory_lock(hashtextextended(id, 0))` na vlastním spojení
  `pg.Client` (otevře se na jednu změnu, `end()` zámek uvolní, i při pádu procesu ho uvolní konec
  spojení). Proč ne zámek v paměti: neřadí změny mezi pody (dva pody při rolling update, víc replik).
  Proč ne `SELECT ... FOR UPDATE` ani `pg_advisory_xact_lock` v interaktivní transakci Prisma:
  zápisy změny (ukazatel, verze, historie) musí být potvrzené dřív, než běží test dostupnosti, takže
  jdou přes pool mimo zamykající transakci; řádkový zámek by je zablokoval (zámek drží transakce,
  zápis jde jiným spojením). Transakce Prisma navíc má `timeout` (změna s velkým archivem trvá minuty)
  a čekající změna by držela spojení z poolu `pg` (výchozí max 10): deset čekajících nebo běžících
  změn by vyčerpalo pool a držitel zámku by na spojení pro své dotazy čekal donekonečna. Vlastní
  spojení na zámek pool nezatěžuje. Nelze-li zámek získat (databáze nedostupná), `503
  {"message": "Změnu teď nelze provést, zkuste to znovu."}`.
- Zámek drží celou změnu včetně historie a notifikací: jen tak platí „aktuální je verze z později
  zapsaného záznamu historie“ (test B08). Čekání na zámek není omezené, trvání držitele omezují
  timeouty S3, testu dostupnosti a notifikací.
- Rozsah zámku: nový prototyp od založení (id `randomUUID()` se vygeneruje a zamkne před `create`),
  nová verze od rezervace čísla, návrat celý od načtení prototypu. Kontrola archivu běží mimo zámek
  (stav prototypu nemění). Nová verze proto čte dosavadní aktuální verzi (`previousNumber`) až pod
  zámkem v `reserveVersionNumber`, ne z hledání před kontrolou. B09 obalí smazání `this.lock.run`.
- `pg` (8.23.1, už nainstalovaný přes `@prisma/adapter-pg`) a `@types/pg` přidány jako přímé
  závislosti backendu.
- **Nový test ke změně B07:** `test/deploy-lock.int-spec.ts` „druhé nahrání přijde během testu
  dostupnosti prvního“: `jest.spyOn` na skutečném `AvailabilityCheck.check` spustí během testu
  dostupnosti verze 3 nahrání verze 4 a čeká na něj nejvýš 3 s (jako testy B09). Bez zámku skončila
  verze 3 `NEUSPECH` (test dostupnosti viděl verzi 4) a SVC-06 vrátil ukazatel na verzi 2, ač verze 4
  prošla. Se zámkem obě `USPECH` a aktuální je verze z později zapsaného záznamu. Testy B07 se nemění.
- Návrat: pořadí UUID `404`, zámek, prototyp `404`/`503`, verze `404` („Verze N neexistuje.“, číslo
  nad rozsah `Int` = `404` bez dotazu), `409` („Verze N už je aktuální.“, text jako FE mock). Validace
  v kontroleru: `versionNumber` jen JSON celé číslo >= 1, jinak `400` „Číslo verze musí být celé
  číslo od 1.“; `simulate` přes `parseSimulate` (`NEDOSTUPNOST | CHYBA_ZAPISU`).
- SVC-03 = jeden `update` ukazatele mimo transakci (potvrzený hned). `CHYBA_ZAPISU` registruje fault
  `write` a SVC-03 volá `throwIfActive` (platí i fault registrovaný zvenku). Krok „Verze N“ (jako
  fixture FE), při chybě „Změna aktuální verze v databázi selhala.“, chyba pro uživatele „Vybranou
  verzi se nepodařilo nastavit jako aktuální.“. SVC-06 návratu zapíše původní ukazatel vždy, i když
  změna selhala (stejná hodnota nevadí, bez příznaku).
- SVC-05 návratu: SHA-256 `index.html` vybrané verze se spočítá proudem z `StorageService.read`; když
  nejde přečíst, krok testu `CHYBA` a chyba „Soubor index.html vybrané verze se nepodařilo přečíst
  z úložiště.“ (SVC-06 a SVC-07 následují). Test dostupnosti a koncová větev jsou společné s nahráním
  (`DeployService.testAndFinish`); Slack nese popis vybrané verze.
**Proč:** ticket B08 a Q-B08-1; mechanismus zámku zadání neurčuje.
**Alternativy:** zámek v paměti (jen jeden pod), řádkový zámek nebo `pg_advisory_xact_lock` v transakci
(viz výše), `409` pro souběžnou změnu (Q-B08-1 předpokládá řazení).
**Stav:** čeká na potvrzení

## 2026-12-06 D01 Image a compose profil `app`
**Kdo:** be-dev
**Rozhodnutí:**
- `Dockerfile` na `node:24-alpine` (stejný základ jako pomocné kontejnery v compose), tři fáze:
  `build` (FE i BE), `deps` (`npm ci --omit=dev --ignore-scripts -w backend`), runtime. Běží jako
  `USER 1000:1000` (číselně, aby Kubernetes ověřil `runAsNonRoot`), PID 1 je `tini`, protože node
  jako PID 1 ignoruje SIGTERM. Start: `prisma migrate deploy`, pak `node dist/main`.
- Prisma CLI pro migrace bere image z produkčního stromu: `prisma` je volitelný peer
  `@prisma/client`, `npm ci --omit=dev` ho z lockfile nainstaluje ve stejné verzi. `npm rebuild
  @prisma/engines` stáhne schema engine pro musl, `test -f` shodí build, kdyby CLI ze stromu zmizelo.
  `backend/package.json` se neměnil (souběžně ho upravuje B07).
- Compose profil `app`: proměnné z `env_file: .env.example` (tím jsou v kontejneru vždy všechny
  z `.env.example`, i nově přidané), volitelně `.env.app` (v `.gitignore` přes `.env.*`) pro AK-23,
  `environment` přebije adresy na compose síť (`postgres:5432`, `garage:3900`, `mailpit`) a cesty
  v image. `NODE_ENV=development`, protože lokálně běží HTTP (review B02a). `read_only` + `tmpfs /tmp`.
- Issuer `http://localhost:8080/...` (KC_HOSTNAME) musí platit pro prohlížeč i aplikaci. Aplikace
  sdílí síťový jmenný prostor s kontejnerem `app-net`, který publikuje port 3000 a přeposílá
  `127.0.0.1:8080` na `keycloak:8080` (`docker/app/forward.mjs`, image `node:24-alpine`, žádný nový).
  Vlastníkem jmenného prostoru je `app-net`, ne `app`, aby restart `app` (AK-23) síť nerozbil.
- `.dockerignore` vynechává `*.tsbuildinfo`, jinak by inkrementální `tsc` v buildu nic nevygeneroval.
**Proč:** ticket D01 a review B02a; jak image a compose postavit, zadání neurčuje.
**Alternativy:** `network_mode: host` (Postgres by byl na 5433 hostu, port 3000 na všech
rozhraních); změna KC_HOSTNAME na jméno platné v obou sítích (rozbije `.env.example` a testy);
Prisma CLI v samostatné složce `npm install prisma@<verze>` (+256 MB a tranzitivní verze mimo
lockfile); `prisma` do `dependencies` (zásah do souboru B07).
**Stav:** čeká na potvrzení

## 2026-12-06 D01 Manifesty pro `k8s-unstable`
**Kdo:** be-dev
**Rozhodnutí:**
- `deploy/k8s/` jako kustomizace (`kubectl apply -k`). Doména je jen v `configmap.yaml`
  (`PROTOTYPE_DOMAIN`), hostname HTTPRoute `*.<doména>` doplní `replacements` (oddělovač `*.`,
  index 1). Tag image je v `kustomization.yaml` (`images.newTag`). `secret.example.yaml` v kustomizaci
  není, `apply -k` tak nikdy nepřepíše skutečný Secret prázdnými hodnotami.
- Jména: namespace `prototypy` (s Pod Security `restricted`), ServiceAccount, ConfigMap, Secret,
  Deployment, Service a HTTPRoute `portal`; bucket `prototypy`, databáze a uživatel `portal`.
- Tajemství v Secretu: `DATABASE_URL`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`,
  `OIDC_CLIENT_SECRET`, `SESSION_SECRET`, `SMTP_PASSWORD`, `SLACK_WEBHOOK_URL`. Vše ostatní
  z `.env.example` je v ConfigMap (kontrolováno porovnáním seznamů).
- Deployment: `replicas: 1` (review B04), výchozí RollingUpdate, startupProbe 60 x 2 s kvůli migracím,
  readiness a liveness na `/healthz`, requests 100m / 256Mi, limit paměti 512Mi bez limitu CPU,
  `emptyDir` `/tmp` se `sizeLimit: 3Gi` (dvě souběžná 1 GB nahrání), `TMP_DIR=/tmp`.
- HTTPRoute bez `sectionName` (Gateway `web` má listenery `http` i `https`), `timeouts.request: 1h`.
- Limit souběžných spojení na IP doporučen v NPM (`limit_conn`), ne na Envoy: ClientTrafficPolicy
  umí jen limit spojení celkem a Gateway patří infrastruktuře.
- Ověření: `kubectl apply --dry-run=client` bez API serveru nejde (kubectl i v tomto režimu stahuje
  discovery a čte živý objekt, ověřeno v `registry.k8s.io/kubectl:v1.37.3`: „unable to recognize ...
  connection refused“). Místo toho `kubectl kustomize` v dockeru (sestavení, replacement domény
  a tagu). Schémovou kontrolu (kubeconform) oprávnění v této session nepustilo.
**Proč:** ticket D01, plán (Nasazení), konvence `ski-net` (Gateway `web` v `envoy-gateway-system`,
NPM před ní, stav mimo cluster, Postgres na `data` VM, Garage přes `s3.rozekja.cz`).
**Alternativy:** doména na dvou místech a `sed` v runbooku; ConfigMap přes `configMapGenerator`
(automatický restart při změně, ale hash v názvu a staré ConfigMapy zůstávají); lokální
`kube-apiserver` v dockeru pro `--dry-run=server` (CLAUDE.md: žádný lokální Kubernetes).
**Stav:** čeká na potvrzení

## 2026-12-06 D01 Doplňky z review B02a: test limitu přihlášení, úklid harnessu
**Kdo:** be-dev
**Rozhodnutí:**
- `auth-session.int-spec.ts`: čtyři `/auth/login` v jednom prohlížeči, dokončení nejstaršího přes
  Keycloak vrátí 400 bez session, dokončení druhého nejstaršího projde. Mutace
  `MAX_PENDING_LOGINS` na 4 i na 2 test shodí (ověřeno na kopii repa ve scratchpadu, aby souběžné
  běhy B07 neviděly zmutovaný kód).
- `harness/run.ts`: selže-li cokoli po založení databáze (úklid starých bucketů, založení bucketu,
  migrace), `createRunResources` zavolá `dropRunResources` a chybu pošle dál; Jest při chybě
  globalSetup globalTeardown nespustí. Ověřeno během s neplatným jménem bucketu: nová verze databázi
  smaže, původní ji nechala.
**Proč:** ticket D01, doplněno z review B02a.
**Stav:** čeká na potvrzení

## 2026-12-06 B09 Implementace smazání prototypu
**Kdo:** be-dev (implementace B09)
**Rozhodnutí:**
- `DeployService.deletePrototype(prototypeId, input)`: neplatné UUID `404` bez zámku, pak
  `PrototypeLock.run` a pod zámkem hledání aktivního prototypu (`404`/`503` jako B08). Pod zámkem,
  protože souběžná nová verze by jinak po smazání zapsala soubory do `<id>/` (testy souběhu B09).
- Pořadí SVC-04: `StorageService.deletePrefix(id)` (simulace `CHYBA_MAZANI` = fault `delete` na dobu
  požadavku), pak `SMAZANY` a `deletedAt` jedním `update`. Subdoménu uvolní částečný unikátní index,
  `currentVersionId` se nemění (obsluha bere jen `AKTIVNI`), verze a historie zůstanou.
- Selhání (mazání v úložišti, nebo změna stavu v databázi po smazání souborů) = `200 NEUSPECH`, krok
  „Smazat prototyp a uvolnit subdoménu“ `CHYBA` s `detail` „Mazání souborů v úložišti selhalo.“ nebo
  „Změna stavu prototypu v databázi selhala.“, chyba „Prototyp se nepodařilo smazat. Zkuste smazání
  zopakovat.“ (platí pro obě příčiny), `currentVersionNumber` dosavadní aktuální verze, tedy i `url`.
  Selže-li databáze až po smazání souborů, prototyp zůstane `AKTIVNI` bez souborů (obsluha `404`) a
  opakované smazání ho dokončí; `deletePrefix` nad prázdným prefixem projde.
- Nová metoda `DeployOutcome.failDeletion(target, steps, user, error)`: jen záznam `SMAZANI`
  `NEUSPECH`, bez SVC-06, SVC-07 a Slacku. Když se záznam nezapíše, `warnings` nese „Záznam v historii
  se nepodařilo zapsat.“ jako u SVC-08; kroku historie v odpovědi není (testy chtějí jediný krok).
- Úspěch přes `DeployOutcome.succeed` s cílem `versionNumber: null`, `currentVersionNumber: null`
  (`url: null`), Slack se subdoménou a jménem mazajícího.
- `DELETE /api/prototypes/:id` v `DeployController`: tělo nepovinné (`body ?? {}`), `simulate` přes
  `parseSimulate` s povolenou hodnotou jen `CHYBA_MAZANI`. Testy B09 se neměnily.
**Proč:** ticket B09 a záznam „B09 Testy smazání…“; chybu změny stavu v databázi zadání neurčuje.
**Stav:** čeká na potvrzení

## 2026-12-06 Hlavní agent: upřesnění kontraktu `DeployResult.url` (Q-B09-1)

`url` je `null` právě tehdy, když `currentVersionNumber` je `null` (subdoména nic neobsluhuje), tedy
i u úspěšného smazání. Neúspěšné smazání vrací adresu prototypu, který dál běží, jak to už dělá B07
a čeká fixture FE `deleteFailed`. `docs/api.md` upraven, chování kódu se nemění. Stav: čeká na potvrzení.

## 2026-12-06 B07 oprava po review (FE): `total` v odpovědi 422
**Kdo:** fe-dev (implementace B07, kolo 1)
**Rozhodnutí:**
- `CheckFailedResponse` má `total: number` podle nového kontraktu. `UploadForm` čte tělo 422 jako
  `Partial`, `CheckErrorList` bere `total` volitelně a bez něj (starší odpověď) počítá délku pole.
  Prázdné tělo 422 dál vede na obecnou hlášku jako dosud.
- Souhrnnou položku FE pozná jen podle počtu: když `total > errors.length`, poslední položka je
  souhrn. `file: null` jako znak nestačí, mají ho i chyby S1, K1 a K2, a S1 nebo K2 může být
  poslední i bez souhrnu.
- Souhrn se kreslí jako samostatný řádek seznamu přes celou šířku, jen věta v `inkMuted`, bez
  rámečku pravidla a bez cesty, s linkou nad sebou jako ostatní řádky.
- Testy: fixture `checkErrors` doplněna o `total: 4`, odpověď S1 v testu AK-03 o `total: 1` (typ
  `total` vyžaduje), nová fixture `truncatedCheckErrors` (100 chyb K5 a souhrn, `total: 151`).
  Nové testy v `NewPrototypePage.test.tsx` (151 chyb, S1 pod limitem s kódem, 422 bez `total`) a
  `CheckErrorList.test.tsx` (tvary 1 chyba, 2 a 4 chyby, 5, 22 a 151 chyb).
**Proč:** zadání hlavního agenta k review B07; jak poznat souhrn, kontrakt neurčuje.
**Známé omezení:** při přesně 101 chybách backend pošle 100 chyb a souhrn „… a další 1 chyba.“,
`total` je 101 a rovná se délce pole. FE souhrn nepozná a vykreslí ho jako řádek s kódem pravidla a
prázdnou cestou. Řešení na straně backendu: souhrn posílat, až když vynechá aspoň 2 chyby (při 101
poslat všech 101), pak platí `total > errors.length` právě tehdy, když souhrn existuje.
**Stav:** čeká na potvrzení

## 2026-12-06 B07 Oprava po review kolo 1: 422 s `total`, popis chyby uložení, SVC-06, časový limit požadavku
**Kdo:** be-dev (oprava B07 po review kolo 1), body 1 až 5 rozhodl hlavní agent
**Rozhodnutí:**
- **Odpověď 422 je `{ errors: CheckError[], total: number }`** (rozhodnutí hlavního agenta, změna
  kontraktu v `docs/api.md`). `total` je skutečný počet porušení včetně těch nad limit, souhrnná
  položka se do něj nepočítá. Pravidlo souhrnu (doplnění hlavního agenta po FE části): `total` do 101
  = všechny chyby bez souhrnu; od 102 = prvních 100 a souhrn „… a další N chyby.“ / „… a dalších N
  chyb.“ s N >= 2, protože FE pozná souhrn jen podle `total > errors.length` a souhrn jedné chyby by
  zabral místo té chyby. Text „… a další 1 chyba.“ tím zmizel. Rozhraní: `ArchiveChecker.evaluate(path,
  maxErrors)` vrací `CheckResult { errors, total }`, `check` zůstává a vrací jen `errors`;
  `CheckFailedException(errors, total = errors.length)`. U nové verze i prototypu je `total` součet
  chyb subdomény a `total` kontroly archivu (`maxErrors = 100 - chyby subdomény`).
- **Změněné testy:** `checks-archive-b07.int-spec.ts` „101 chyb: … souhrn „… a další 1 chyba.““ je
  nahrazen testem „101 chyb se vrátí všechny a bez souhrnu“ (doplnění hlavního agenta k bodu 1);
  `deploy-new-prototype.int-spec.ts` `expectRejected` a souběh S3 a `deploy-new-version.int-spec.ts`
  test 422 čekají nově i `total` (změna kontraktu).
- **Popis chyby uložení** (SVC-02 „s popisem chyby zápisu“, AK-27): `error` v odpovědi, historii
  a e-mailu je „Archiv se nepodařilo uložit jako novou verzi.“ a za ním `detail` kroku uložení:
  „Zápis souborů do úložiště selhal.“ (`StorageWriteError`), „Záznam verze se nepodařilo zapsat do
  databáze.“ (dřív „Verzi se nepodařilo založit.“), nebo chyba dat archivu, která není chybou
  úložiště: „Soubor <cesta> v archivu je poškozený.“ (proud položky selže, např. data neodpovídají
  deklarované velikosti) a text K2 `tooLarge()` „Archiv nebo jeho rozbalený obsah je větší než …“
  (měřič rozbalených bajtů). Chybu zdroje poznám posluchačem `error` na proudu z archivu, jen dokud
  měřič není zničený (když ho zničí úložiště, zdroj selže až jako důsledek).
- **SVC-06 nahrání po chybě nepřestane**: každý krok se zkusí a chyby se spojí do `RestoreError`
  (`AggregateError`, zaloguje se jako jeden řádek se všemi příčinami). Výjimka oproti rozhodnutí
  hlavního agenta („pokusit se o všechny kroky“): když se nepodaří vrátit ukazatel (nová verze) nebo
  nastavit `SMAZANY` (nový prototyp) a nová verze už je aktuální, její záznam ani soubory se nemažou.
  Smazání záznamu by přes `onDelete: SetNull` vyprázdnilo ukazatel a smazání souborů by subdoménu
  nechalo vracet 404; takto subdoména dál obsluhuje novou verzi, která aspoň existuje celá, a stav
  opraví správce. Ostatní kroky (smazání záznamu a smazání souborů) na sobě nezávisí a zkusí se oba.
- `RestoreError.currentVersionNumber` je to, co subdoména obsluhuje po obnovení; `DeployOutcome.fail`
  jím přepíše `currentVersionNumber` výsledku, `url` se řídí ním (`null` jen když nic). Návrat na
  verzi (B08) a smazání (B09) se nemění, jejich `restore` hází obyčejnou chybu a výsledek zůstává.
- **`UPLOAD_REQUEST_TIMEOUT_MS`** (výchozí 3 600 000 = 1 h, 0 = bez limitu) do `AppConfig`
  (`uploadRequestTimeoutMs`) a `.env.example`; `configureApp` ho nastaví jako `requestTimeout` HTTP
  serveru (Node má výchozích 300 s). Platí pro celý server, nahrání nejde odlišit dřív, než přijdou
  hlavičky. ConfigMap D01 doplní hlavní agent. Test ověřuje hodnotu na serveru, chování by se čekalo
  až na kontrolu spojení Node (30 s).
- **Testy přeživších mutací:** měřič rozbalených bajtů: hranice přes komprimovaný archiv s obsahem
  přesně na limitu (projde, `>=` ho shodí) a překročení přes `jest.spyOn(ZipArchive.prototype,
  'openReadStream')`, které pro jednu položku vrátí víc dat, než deklaruje. Jinak k měřiči dojít
  nejde: kontrola sčítá deklarované velikosti a yauzl u deflate odmítne víc bajtů, než je
  deklarováno, u stored položek velikosti porovná už v adresáři. Shoda při výběru pravidla souhrnu:
  110 x K4 a 10 x K6 dá souhrn K4.
- **Souběh nové verze s návratem na verzi** (bod 2): dva testy v `deploy-new-version.int-spec.ts`
  (návrat během testu dostupnosti nahrání a naopak). Ověřeno na kopii backendu ve scratchpadu
  s `PrototypeLock.run` bez zámku: oba testy i test B08 `deploy-lock.int-spec.ts` (zpožděné SVC-05
  prvního nahrání, bez zámku vidí obsah druhého) padají na `NEUSPECH`. Mutace měřiče (`>=`, `false`)
  a výběru pravidla (`>=`) testy shodí, ověřeno tamtéž.
- Pomocník testů `refuseStatement(name, table, event, when)` a `allowStatements()` v
  `test/harness/deploy.ts`: skutečná databáze odmítne příkaz triggerem (vzor testu SVC-08).
**Proč:** review B07 kolo 1 a rozhodnutí hlavního agenta; podoby textů a výjimku při nevráceném
ukazateli zadání neurčuje.
**Stav:** čeká na potvrzení

## 2026-12-06 D01a Doladění image, manifestů a runbooku po review
**Kdo:** be-dev
**Rozhodnutí:**
- **`/tmp` a souběžná nahrání:** `emptyDir` zůstává `sizeLimit: 3Gi` (dvě nahrání v plné velikosti
  1 GiB + 1 B najednou), kontejner má `ephemeral-storage` request 3Gi a limit 4Gi (rezerva na logy,
  root FS je jen ke čtení). Request v plné výši: plánovač dá pod jen na uzel s místem a při
  nedostatku disku kubelet vystěhuje nejdřív pody nad svým requestem. Přes `sizeLimit` kubelet pod
  vystěhuje hned i se všemi požadavky; bez limitu by plný disk uzlu (20 GB) vyvolal DiskPressure a
  vystěhování i cizích podů, chybu ENOSPC v aplikaci nedá ani jedna varianta. Tři souběžná nahrání
  kolem 1 GB v malém týmu s HTML prototypy jsou nepravděpodobná, větší limit by bral místo uzlům
  s 20 GB disku. Paměťový `emptyDir` nejde (limit paměti 512Mi), StorageClass v clusteru není.
- **Ukončení:** `terminationGracePeriodSeconds: 120` (B08a dokončí rozběhnuté změny) a `preStop`
  `sleep: 5 s`, aby Envoy vyřadil endpoint dřív, než server přestane přijímat. Runbook: nic
  neaplikovat ani nerestartovat během nasazení prototypu, nahrání 1 GB trvá déle než 120 s.
  Compose `app` má `stop_grace_period: 2m`, `cap_drop: [ALL]` a `no-new-privileges` jako pod.
- **`imagePullPolicy: Never`** místo `IfNotPresent`: registry není, uzel bez importovaného image
  hlásí `ErrImageNeverPull` místo pokusu o Docker Hub. Runbook po importu image připne
  (`io.cri-containerd.pinned=pinned`), jinak by ho GC kubeletu při zaplnění disku smazal; staré tagy
  se mažou ručně (`ctr images rm`), nechává se aktuální a předchozí.
- **Jedno místo pro úpravy:** `deploy/k8s/` v repu. Tag se zapisuje do `kustomization.yaml` v repu
  a commituje (commit po commitu image, `deploy/` do image nejde), adresář jde na control plane
  `rsync --delete` při každé změně. AK-23 se tak mění v repu, ne `sed` na control planu.
- **Image:** v runtime fázi smazané npm, npx, corepack a yarn. Velikost zůstává 779 MB (166 MB
  obsahu): soubory jsou ve vrstvě základního image, smazání je jen skryje, ale v kontejneru ani pro
  skener nejsou. Před `npm ci` se kopíruje jen `schema.prisma` a npm má cache mount BuildKitu;
  ověřeno, že nová migrace nechá obě vrstvy `npm ci` z cache. `NO_COLOR=1` v image (logy bez ANSI,
  ověřeno). `.dockerignore`: `**/.env*` s výjimkou `!**/.env.example`.
- **Pod Security:** namespace má `enforce`, `warn` i `audit` na `restricted`; `warn` ukáže porušení
  už při `apply` Deploymentu.
- **Selhaná migrace (P3009):** runbook s pomocným podem (stejný image a Secret, `sleep`, restricted)
  a `prisma migrate resolve`. Ověřeno lokálně na scratch databázi s tímto image (`--read-only`,
  `--cap-drop ALL`): Prisma migraci po chybě nevrací (tabulka z prvního příkazu zůstala), druhý start
  hlásí P3009, `resolve --rolled-back` ji uvolní. Proto v runbooku ruční vrácení nebo dokončení a
  záloha `pg_dump` před aktualizací s migrací.
- ConfigMap doplněna o `UPLOAD_REQUEST_TIMEOUT_MS: 3600000` (stejná hodina jako HTTPRoute a NPM);
  klíče ConfigMap + `secret.example.yaml` = klíče `.env.example`, bez duplicit (porovnáno skriptem).
- Certifikát `*.proto.rozekja.cz` bez pluginu WEDOS: runbook popisuje ruční DNS challenge
  (certbot `--manual`, Custom certificate v NPM, obnova po 90 dnech) a delegaci `proto` k providerovi,
  kterého NPM umí. Doporučena ruční cesta, viz Q-D01-5.
**Proč:** review D01 kolo 1; zadání tyto provozní detaily neurčuje.
**Alternativy:** zploštit runtime image (`FROM scratch` + `COPY --from`) kvůli úspoře asi 24 MB za npm
a yarn, nebo `alpine` s binárkou node (vazba na verzi musl a libstdc++); `sizeLimit` 5Gi; ruční
`kubectl run --overrides` místo manifestu pomocného podu.
**Stav:** čeká na potvrzení

## 2026-12-06 B07 drobnost z review kolo 2 (FE): oddělovač tisíců v počtech
**Kdo:** fe-dev
**Rozhodnutí:**
- `plural` ve `frontend/src/format.ts` formátuje počet přes `Intl.NumberFormat('cs-CZ')` jako
  backend (`backend/src/common/czech.ts`), tisíce tedy dělí nezlomitelná mezera U+00A0:
  nadpis „Kontrola neprošla: 19 999 chyb“ sedí se souhrnem „… a dalších 19 899 chyb.“. Pod tisíc
  beze změny. Týká se i souhrnu historie („1 000 změn, …“), jiná místa `plural` nevolají.
- `formatSize` zůstává bez oddělovače (`useGrouping: false`, „1023,5 kB“), čísla nad tisíc tam
  vyjdou jen těsně pod hranicí jednotky a mezera by je četla jako dvě hodnoty.
- `formatDateTime` dál mění nezlomitelné mezery na obyčejné, `plural` ne: U+00A0 v počtu brání
  zalomení řádku uprostřed čísla.
- Testy: `format.test.ts` (1 000, 1 002, 19 999, 1 234 567 s U+00A0; 151 a 999 bez oddělovače),
  `CheckErrorList.test.tsx` (nadpis pro 1 000 a 19 999). Nadpis se ověřuje přes `textContent`,
  protože přístupné jméno i `toHaveTextContent` U+00A0 mění na mezeru a rozdíl by neviděly.
**Proč:** review B07 kolo 2, sjednocení s formátem backendu.
**Stav:** čeká na potvrzení

## 2026-12-06 B08a/B09a Zámek, šetrné ukončení, 415 a české chyby (doladění po review)
**Kdo:** be-dev
**Rozhodnutí:**
- **Mez rozpracovaných změn** `MAX_PENDING_CHANGES` (výchozí 10, aspoň 1): počítá změny v procesu,
  které na zámek čekají i které ho drží, protože každá drží vlastní spojení do Postgresu. Další
  změna dostane hned `503 „Změnu teď nelze provést, zkuste to znovu.“`. Mez je na proces, ne na
  prototyp: spojení vyčerpá i hodně změn různých prototypů. 2 pody při rolling update = nejvýš
  2 x (pool Prisma 10 + 10) spojení.
- **`CHANGE_LOCK_TIMEOUT_MS`** (výchozí 300 000 = 5 min, 0 = bez limitu) jako `lock_timeout`
  zamykacího spojení, pak `503`. Mění předpoklad Q-B08-2 (čekání bez omezení), viz Q-B08-3.
  Spojení má `connectionTimeoutMillis` 5 s a TCP keepalive po 10 s (konstanty, ne proměnné), a po
  připojení `SET client_connection_check_interval = 1000`: Postgres jinak uzavřené spojení
  čekající na zámek nepozná, dokud zámek nedostane (Postgres pod 14 příkaz odmítne, jen varování
  v logu a čekání se pak uvolní až se zámkem nebo po `lock_timeout`). `client.end()` se nečeká,
  odpověď na něm nevisí; `pending` klesá hned.
- **Klient odešel** (`res` `close` bez dokončení, `clientGone` v kontroleru, `DeployInput.signal`
  pro všechny čtyři změny): čekání na zámek se zruší ukončením spojení a změna se neprovede.
  Kontroluje se i hned po získání zámku. Klient odpověď nevidí, je to `503`.
- **SIGTERM:** `main.ts` volá `enableShutdownHooks(['SIGTERM', 'SIGINT'])`.
  `PrototypeLock.beforeApplicationShutdown` přestane brát změny (`503`), zruší čekající a počká
  na běžící. Klient Prisma a S3 se zavírají až v `onApplicationShutdown` (dřív `onModuleDestroy`),
  tj. po zavření HTTP serveru: Nest volá `onModuleDestroy` před `beforeApplicationShutdown`
  a rozběhnutá změna by přišla o databázi. Čtení server obsluhuje dál, dokud změny neskončí.
  Vlastní limit na dokončení aplikace nemá, hranicí je `terminationGracePeriodSeconds` (120 s)
  a `stop_grace_period` v compose. Test spouští `src/main.ts` jako proces (`test/harness/lock.ts`
  `startAppProcess`). V `test/storage-unreliable-s3.int-spec.ts` a `harness/s3-stub.ts` proto
  přejmenované volání `onModuleDestroy()` na `onApplicationShutdown()`, test jinak beze změny.
- **Hlášky 503:** návrat a smazání při chybě databáze při čtení prototypu nebo verze (`findVersion`
  dřív `500`) vrací stejnou hlášku jako zámek; „Kontrolu nelze dokončit…“ zůstává jen u nahrání,
  kde prototyp hledá kontrola.
- **Obnovení u návratu selže:** `RestoreError` s číslem verze, na kterou ukazatel opravdu ukazuje
  (vybraná, pokud se změna povedla, jinak původní), odpověď pak má správné
  `currentVersionNumber` i `url` (stejně jako oprava B07).
- **`versionNumber`** musí být `Number.isSafeInteger`, jinak `400`: `1e300` dřív prošlo jako celé
  číslo a hláška 404 zněla „Verze 1e+300 neexistuje.“.
- **415:** `current-version` a `DELETE` s neprázdným tělem (`Transfer-Encoding` nebo
  `Content-Length` nad 0), které není `application/json`, vrací
  `415 „Tělo požadavku musí být ve formátu JSON.“`. `Content-Length: 0` bez typu je bez těla
  (Q-F04-2). Dřív `text/plain` i formulář prošly a smazání proběhlo naostro bez `simulate`.
- **Chybová těla:** globální `HttpErrorFilter` (`src/common/http-error.filter.ts`, v `configureApp`)
  odstraní z každé `HttpException` pole Nestu `statusCode` a `error`. Chyby, které Nest převádí
  z Express a body-parseru (mají `cause`), dostanou český text: nevalidní JSON
  `400 „Tělo požadavku není platný JSON.“`, ostatní „Požadavek nelze zpracovat.“. Výjimky
  vytvořené řetězcem (`Chybí login.`) dají `{ message }` s tím řetězcem. Anglický text zůstává jen
  u neznámé cesty Nestu („Cannot GET …“), ta se v portálu nevolá.
- **`UPLOAD_REQUEST_TIMEOUT_MS`** musí být 0 nebo aspoň 60 000, jinak aplikace nenastartuje: Node
  hodnotu pod `headersTimeout` (60 s) prohodí s ním a nižší limit by neplatil (ověřeno
  v Node 24: `requestTimeout` 1 s s `headersTimeout` 3 s ukončil požadavek po 3 s).
- Testy: `deploy-lock-b08a`, `deploy-shutdown`, `rollback-version-b08a`, `delete-prototype-b09a`,
  `deploy-new-prototype-b08a`. Chyba čtení z databáze v testu: dočasné přejmenování sloupce
  (`ALTER TABLE ... RENAME COLUMN`), protože role `prototypy` v compose je superuser a `REVOKE`
  na ni nepůsobí. Částečné selhání mazání prefixu: `startS3Proxy` v `harness/s3-stub.ts` předává
  vše do Garage a od zadané dávky odpoví na `POST ?delete` 500 (hlavička Host zůstává, podpis
  platí).
**Proč:** review B08 a B09 kolo 1 a B07 kolo 2; meze, časy a texty zadání neurčuje.
**Alternativy:** mez jen na čekající změny jednoho prototypu (neomezí spojení), `pg_cancel_backend`
z jiného spojení místo `client_connection_check_interval`, `return503OnClosing` Nestu (odmítl by
i čtení), nastavit `headersTimeout` podle `UPLOAD_REQUEST_TIMEOUT_MS` místo validace.
**Stav:** čeká na potvrzení

## 2026-12-06 Q01 Prostředí a data pro proklik AK
**Kdo:** qe
**Rozhodnutí:**
- **Samostatná databáze a bucket.** Proklik běžel dvakrát od čistého stavu: Chromium nad
  `prototypy_qe` a `prototypes-qe`, Firefox nad `prototypy_qe_ff` a `prototypes-qe-ff`. Obojí
  založeno před během a po něm smazáno. `DATABASE_URL` nejde přepsat přes `.env.app`, protože ho
  služba `app` nastavuje v `environment` (má přednost před `env_file`), proto přepis ve vlastním
  compose souboru mimo repo (`docker compose -f docker-compose.yml -f <scratch>/compose.qe.yml`).
  `S3_BUCKET`, `DEMO_FAULTS=true` a `SLACK_WEBHOOK_URL` šly přes `.env.app`, ten je po běhu smazaný.
- **Slack přes stub, ne jen log.** Kontejner `node:24-alpine` v síti `prototypy_default` přijímá
  webhook, ukládá zprávy a na přepínač vrací 500. Jen tak šlo ověřit obsah zprávy a druhou část
  AK-17 (selhání odeslání).
- **Data pro AK-18 a AK-20 přes SQL.** Aplikace zapisuje čas serveru a historie je append-only,
  listopadové záznamy proto vznikly `INSERT` do `HistoryEntry` (trigger nevypnutý, `UPDATE` historie
  ověřeně selže). Prototypy, verze a soubory vznikly přes UI, jen `uploadedAt` verzí
  a `createdAt` znovu založeného `demo-klient` posunuty na 1. 11. 2026. Přidán záznam
  `demo-hranice` 1. 12. 2026 00:15 místního času (30. 11. 23:15 UTC) na ověření hranice měsíce.
- **AK-25 bez clusteru:** manifesty přes `kubectl kustomize` (offline, bez kontextu clusteru)
  a běžící kontejner bez tokenu; `kubectl auth can-i` zůstává na runbook kap. 5.
**Proč:** zbytky v dev DB a bucketu (`d01-demo` aj.) by zkreslily AK-18 a AK-20; zadání ani
ticket neurčují, jak data připravit.
**Alternativy:** dev DB s filtrováním (seznam pro AK-20 by obsahoval cizí prototypy), posun
systémového času kontejneru (image nemá faketime).
**Stav:** čeká na potvrzení

## 2026-12-06 Q01a Hlášky S1, e-mail bez odkazu, text do Slacku, návrat po přihlášení (BE)
**Kdo:** be-dev
**Rozhodnutí:**
- **S1 podle porušení.** Pořád jedna chyba `S1`, `message` skládá věty podle toho, co je porušené:
  znaky (text ze zadání, AK-03 a AK-29 ho dál dostanou beze změny), délka 1-63, pomlčka na kraji.
  Víc porušení najednou dá víc vět v jedné hlášce, ať uživatel opraví vše najednou (FR-07).
  Backend mezery neořezává, `" demo"` dál dostane S1 (ořez dělá FE). Test `prázdná subdoména dá S1`
  v `deploy-new-prototype.int-spec.ts` čekal starý text, teď čeká hlášku o délce; T5 SVC-01 uvádí
  hlášku jen jako příklad.
- **E-mail o neúspěchu (SVC-07).** Zadání chce subdoménu, akci, verzi a popis chyby, odkaz ne.
  Odkaz zůstává, jen když na subdoméně něco běží (stejné pravidlo jako `DeployResult.url`), jinak
  místo něj věta „Prototyp nevznikl, na subdoméně nic neběží.“ `FailureEmail.url` je `string | null`.
  Test AK-13 v `deploy-new-prototype.int-spec.ts` čekal odkaz na `demo-novy`, teď čeká opak.
- **Slack (SVC-09).** Akce je nadpis (`*Nový prototyp*`), pod ním `Odkaz:` nebo `Subdoména:`,
  verze, autor a popis; zdvojení „… prototypu“ zmizelo. Autor je `Jméno (login)`, jen login, když
  se jméno nelíší: obchod pak záznam najde v historii, kde je login. Obsah podle tabulky SVC-09 se
  nemění.
- **`returnTo` po přihlášení (kontrakt v `docs/api.md`).** `GET /auth/login?returnTo=` ho uloží
  do šifrované přihlašovací cookie k danému state, callback po přihlášení vrátí 302 na něj. Platí jen
  cesta začínající jedním `/`, ne `//` ani `/\`, jen tisknutelné ASCII (bez tabulátoru a konce
  řádku, které prohlížeč z adresy vypustí), nejvýš 512 znaků; jinak `/`. Mez drží přihlašovací
  cookie se třemi čekajícími přihlášeními pod 4 kB. Brána SPA bez session posílá
  `/auth/login?returnTo=<původní cesta a dotaz>`, u `/` dál holé `/auth/login`. `dev-login`
  `returnTo` nemá, slouží testům.
**Proč:** postřehy 1, 2, 3 a 5 z `docs/qe-report.md`; zadání texty, formát zprávy ani návrat po
přihlášení neurčuje.
**Alternativy:** S1 jako víc chyb (testy i FE počítají s jednou), e-mail vždy bez odkazu (u nové
verze a návratu odkaz funguje), autor jen login (obchod zná spíš jména), `returnTo` v query
callbacku nebo v `sessionStorage` FE (IdP by ho musel nést, FE by ho četl až po načtení).
**Stav:** čeká na potvrzení

## 2026-12-06 Q01a Upozornění po smazání, reset simulace, návrat po přihlášení, časy, nadpis výsledku (FE)
**Kdo:** fe-dev
**Rozhodnutí:**
- **N1 (SVC-08) na seznamu.** Detail po úspěšném smazání předá seznamu v `DeletedState` i `warnings`
  a celé `steps`. Pod hláškou „Prototyp X byl smazán.“ je každé upozornění jako žluté `Alert` (stejně
  jako ve výsledku ostatních akcí) a pod nadpisem „Kroky s chybou“ jen kroky se stavem `CHYBA`, ve
  stejném mono logu jako výsledek (`StepLog` s `failedOnly`, čísla podle pořadí v celém logu, aby
  bylo vidět, kde smazání skončilo). Bez upozornění a chyb vypadá seznam jako dřív.
- **Reset simulace (postřeh 4).** Volba se vrátí na „Žádná“, jakmile backend vrátí `DeployResult`
  (akce proběhla, úspěšně nebo ne). Po 422, 409, 500 nebo výpadku spojení akce neproběhla
  a volba zůstane pro opakování. V detailu resetuje volbu návratu každý výsledek (i smazání).
- **`returnTo` (postřeh 5).** Při 401 jde FE na `/auth/login?returnTo=` +
  `encodeURIComponent(pathname + search)`; na `/` bez query holé `/auth/login` (backend se na `/`
  vrací sám). Odhlášení dál bez `returnTo`. Hash portál nepoužívá, neposílá se.
- **Hodiny s nulou (postřeh 9).** `formatDateTime` s `hour: '2-digit'` dává `09:05`, `00:30`
  (ověřeno v Chromiu a Firefoxu). Vzor `14:05` v `docs/design.md` platí beze změny. Upravené testy:
  `format.test.ts` (dřív výslovně „hodinu nedoplňuje nulou“), `HistoryPage.test.tsx` (`00:00`),
  `PrototypeDetailPage.test.tsx` (`08:45`).
- **Nadpis výsledku (postřeh 10).** Overline podle akce: „Výsledek nasazení“ (nový prototyp, nová
  verze), „Výsledek návratu na verzi“, „Výsledek smazání“. Během požadavku zůstává „Nasazení“
  / „Probíhá nasazení“ a název oblasti „Průběh a výsledek nasazení“.
- **Pole subdomény.** Při 422 s chybou S1, S2 nebo S3 je pole v chybovém stavu MUI (`error`, červený
  okraj a popisek, `aria-invalid`) až do dalšího odeslání. Před odesláním se hodnota ořízne o mezery
  na krajích a pole ukáže oříznutou hodnotu, tedy to, co skutečně odešlo.
- Testy: helper `mockLocationAssign(path)` nastaví i `pathname` a `search`; test 401 nového
  prototypu teď čeká `returnTo=%2Fprototypy%2Fnovy`. Fixture `deployResults.deleteWithWarnings`.
**Proč:** nález N1 a postřehy 4, 5, 9, 10 z `docs/qe-report.md`; zadání podobu neurčuje.
**Alternativy:** upozornění po smazání nechat na detailu s tlačítkem „Zpět na seznam“ (seznam by
neukázal, že prototyp zmizel), neúspěšné kroky jako další žlutá hlášení (bez čísla kroku a detailu
v mono), reset simulace po každém pokusu (po 422 by se musela volit znovu), `returnTo` vždy
i pro `/`.
**Stav:** čeká na potvrzení

## 2026-12-10 R01 Přestylování FE: postranní lišta, chladná paleta, plynulá šířka (FE)

- Paleta papír `#F3F0E8` + oranžová `#E2531B` působila jako Claude. Nová: chladná šedá `#ECEFF1`,
  bílé plochy, inkoust `#101418`, signální žlutá `#FFD21F` jen jako výplň a pruh. Fokus je obrys
  `ink` (žlutá na bílé by nebyla vidět), průběh linka 4px `ink`.
- Horní lišta nahrazena tmavou postranní lištou (od 900px), pod 900px je táž lišta nahoře. Zůstává
  element `<header>`, aby měla roli `banner`.
- Obsah má plynulou šířku do 110rem místo pevných 1120px. Velikosti písma v rem a kořenová velikost
  roste od 1920px a 2400px šířky, takže na 2K monitoru UI nezůstane malé v úzkém sloupci.
- Ostré rohy, hlavička tabulky na `paper` s linkou `ink`, popisky v Plex Mono, nadpis stránky 30px
  s linkou 2px. `docs/design.md` upravený podle toho, testy vzhledu přepsané na nové hodnoty.
**Proč:** zpětná vazba Jana, vzhled jako generická Claude aplikace a nevyužitá šířka na 2K monitoru.
**Alternativy:** jen nová paleta se stávajícím layoutem (šířku by neřešila), `zoom` na velkých
monitorech (rozbíjí pozicování nabídek MUI).
**Stav:** čeká na potvrzení
- Doplněno: akce v hlavičce stránky („Nový prototyp“, na detailu „Nahrát novou verzi“ a „Smazat prototyp“) stojí vpravo na řádku nadpisu, ne hned za ním (Jan).
- Doplněno: písmo Archivo (UI) a JetBrains Mono (data) místo IBM Plex, celé UI o krok větší: kořen 106,25 %, od 1920px 112,5 %, od 2400px 118,75 % (Jan). Balíčky IBM Plex odebrané.

## 2026-12-10 R01a Opravy po review R01 (FE)

**Kdo:** hlavní agent
**Rozhodnutí:**
- Postranní lišta až od `lg` (1200px), pod tím nahoře. Od 900px brala na 1024px obsahu 255px a tabulky
  verzí a historie přetékaly (nález 1 review R01, AK2 ticketu).
- Token `monoText` (`fontFamily` mono a `wordSpacing: normal`) místo `fontFamily: fonts.mono`, data
  v mono nemají rozvolněné mezery z `body`.
- Bez zaoblení i u kódu pravidla v `CheckErrorList`, odsazení pruhu aktuální verze 12.5px pro padding
  buňky 14px, linka výsledku nasazení 4px jako průběh, při přetahování archivu text `ink` na žluté.
- Oprava záznamu R01: popisky jsou v JetBrains Mono, ne v Plex Mono. Velikosti v `docs/design.md`
  uvedené v rem, ne v px.
**Proč:** nálezy 1 až 8 review R01 (kolo 1).
**Stav:** čeká na potvrzení
