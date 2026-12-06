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
