# Deník práce s AI

Podklad pro protokol ověření. Každý dispatch subagenta: kdy, kdo, hlavní prompt (zkráceně),
co vrátil, co jsme ověřovali, opravovali nebo odmítli.

## 2026-12-06 Analýza a plán

- **Nástroj:** Claude Code (Claude Opus 5.5) jako hlavní agent, řídí subagenty.
- **Prompt (Jan):** podle zadání T4 a T5 napsat prototyp portálu pro správu verzí HTML prototypů,
  BE NestJS, FE React, Postgres, S3 Garage, nasazení na vlastní K8s; vývoj dělají subagenti
  (BE, FE, review, QE), nejdřív testy, pak implementace, review nejvýš 3 vrácení.
- **Výstup:** otázky k infrastruktuře a SSO, plán, kontrakt API, tickety.
- **Ověřeno / opraveno / odmítnuto:**
  - Hlavní agent navrhl Google OIDC. Jan to zamítl: SSO je v požadavcích (FR-01, NFR-01), postaví
    si Keycloak.
  - Hlavní agent navrhl GHCR a GitHub Actions. Jan to zamítl: registry na infře není. Nasazení
    proto jde přes import image do containerd.
  - Doména prototypů má být nastavitelná, wildcard v NPM už existuje.

## 2026-12-06 Druhé kolečko nad tickety

- Jan potvrdil: nasazení bez registry (image se importuje jednou, pak jen při změnách), AK-25 ověří
  na clusteru sám.
- Opraveno podle Jana: realm `prototypy` místo navrženého `firma`, do produkce bez účtů.

## 2026-12-06 B01 a F01 režim TESTY (souběžně)

- **be-dev, prompt:** „Ticket B01, režim TESTY. Výjimka: smíš postavit infrastrukturu testů (workspaces,
  kostra Nest, Jest, docker compose, harness, Prisma schéma), neimplementuj validaci konfigurace,
  /healthz ani SQL migraci s indexem a triggerem. Testy musí padat ze správného důvodu.“
- **fe-dev, prompt:** „Ticket F01, režim TESTY. Jen frontend/. Výjimka: smíš založit Vite projekt,
  test setup, MSW a fixtures podle api.md; chování (lišta, 401, logout, hlavička, formátování,
  téma) neimplementuj.“

## 2026-12-06 F01 výsledek TESTY, start IMPLEMENTACE

- **Výsledek:** 48 komponentových a jednotkových testů, všechny červené ze správného důvodu, sdílené
  MSW handlery a fixtures pro F02 až F05. Agent si ověřil splnitelnost testů dočasnou implementací
  v kopii mimo repo.
- **Ověřeno hlavním agentem:** testy padají na chybějícím chování, ne na kompilaci; nic mimo
  frontend/ kromě logů.
- **Prompt IMPLEMENTACE:** „Ticket F01, režim IMPLEMENTACE, testy neměň, doplň README, zúžit fonty,
  snímky obrazovky zkontrolovat proti seznamu Zakázáno v design.md.“

## 2026-12-06 B01 výsledek TESTY, start IMPLEMENTACE

- **Výsledek:** 26 integračních testů, 16 červených ze správného důvodu (konfigurace, /healthz,
  trigger historie, částečný index), 10 zelených testuje samotnou infrastrukturu. Docker compose
  zdravý a idempotentní, ověřeno i přihlášení přes Keycloak s PKCE.
- **Rozhodnutí agenta k potvrzení:** Postgres na portu 5433 (5432 lokálně obsazený), 1 GB = 1024^3 B,
  SMTP a Slack volitelné, TypeScript 6 místo 7 kvůli typescript-eslint.
- **Odloženo hlavním agentem:** root `npm install` s workspaces až po dokončení FE, aby se agentům
  nepřesouvaly node_modules pod rukama.
- **Prompt IMPLEMENTACE:** „Ticket B01, režim IMPLEMENTACE: loadConfig, /healthz, migrace s indexem
  a triggerem přes --create-only, nesahat do frontend/.“

## 2026-12-06 F01 výsledek IMPLEMENTACE, review kolo 1

- **Výsledek:** 48/48 testů, typecheck, lint, build čisté, testy beze změny. Snímky obrazovky.
- **Ověřeno hlavním agentem:** snímek ukázky tématu proti design.md (papír, inkoust, Plex Mono pro
  data, linky místo stínů, žádná výchozí modrá MUI).
- **Prompt reviewer:** „Review F01 kolo 1, proklikej s VITE_MSW, snímkům implementátora nevěř,
  pořiď vlastní; posuď téma, testy chování, klient a 401/logout podle api.md.“

## 2026-12-06 B01 výsledek IMPLEMENTACE, review kolo 1

- **Výsledek:** 26/26 integračních testů, typecheck a lint čisté, testy beze změny. Migrace s částečným
  indexem a triggerem psaná ručně; agent ověřil `prisma migrate diff`, že ji Prisma nehlásí jako drift.
- **Prompt reviewer:** „Review B01 kolo 1: compose od nuly a idempotence, start bez DATABASE_URL, realm
  do produkce bez účtů a tajemství, použitelnost harnessu pro další tickety; frontend/ ignoruj.“

## 2026-12-06 F01 review kolo 1: VRACENO

- **Nálezy blokující:** chybí záchytná routa a errorElement (výchozí anglická stránka React Routeru
  s emoji, porušuje design i NFR-08); sdílený MSW handler pro multipart zamrzne ve Vitest + jsdom,
  takže by nešly napsat testy uploadu pro F03 a F04.
- **Ověřeno reviewerem nezávisle:** vlastní snímky v Chromiu i Firefoxu, proxy Vite proti echo serveru,
  časy změn testů (implementátor testy neměnil).
- **Rozhodnutí hlavního agenta:** opravit oba blokující nálezy a levná doporučení (téma Chip, Alert,
  LinearProgress; zaokrouhlení velikosti „1024 MB“; tiché selhání odhlášení). Lockfile a workspaces
  vyřeší hlavní agent po přijetí F01.

## 2026-12-06 B01 review kolo 1: VRACENO

- **Nález blokující:** příkaz `docker compose up -d --wait` z README vždy vrátí kód 1 (skončený init
  kontejner) a nečeká na keycloak-init.
- **Ověřeno reviewerem nezávisle:** mutační test (po odstranění triggeru a indexu 4 testy spadnou),
  PKCE přihlášení v Keycloaku, realm do produkce bez účtů a tajemství, harness s dvěma aplikacemi na
  různých portech.
- **Rozhodnutí hlavního agenta:** opravit i doporučení, která by jinak vybouchla v pozdějších ticketech
  (harness nenastaví URL pro test dostupnosti, nevracené process.env, seznamy přípon bez normalizace
  velikosti písmen).

## 2026-12-06 F01 oprava po kole 1, review kolo 2

- **Výsledek opravy:** 69/69 testů, routa `*` a errorElement v layoutu, pomocník `captureFormData()`
  zachytávající XHR i fetch, téma pro Chip, Alert a LinearProgress, opravené zaokrouhlení velikosti.
- **Prompt reviewer kolo 2:** ověřit opravy a zvlášť zkusit napsat test uploadu přes XHR se souborem
  ve scratch kopii, aby se ukázalo, že F03 na infrastruktuře opravdu půjde postavit.

## 2026-12-06 B01 oprava po kole 1, review kolo 2

- **Výsledek opravy:** 34/34 testů. Pomocná služba `init-done` v compose, `up -d --wait` vrací 0 až
  po doběhnutí initů a nenulový kód při selhání initu.
- **Odmítnuto implementátorem se zdůvodněním:** návrh reviewera `docker compose wait` (skryje chybu
  prvního initu) a složený FK (rozbije výchozí UUID v Prisma); místo něj trigger.

## 2026-12-06 F01 review kolo 2: SCHVALENO

- Reviewer si ve scratch kopii napsal test uploadu ve stylu F03 (soubor 3 MB přes XHR) a ověřil, že
  infrastruktura funguje; zároveň zjistil, že MSW nepouští průběžné události nahrávání. Hlavní agent
  to zapsal do decisions-log, aby s tím F03 nepočítal.

## 2026-12-06 B01 review kolo 2: SCHVALENO

- Reviewer mutačně ověřil všechny DB pojistky (odebrání každé shodí aspoň jeden test) a selhání initu
  v izolovaném compose projektu, aby nezasáhl hlavní stack.

## 2026-12-06 B02 TESTY, F02 TESTY a IMPLEMENTACE

- **B02 prompt TESTY:** rozšířen hlavním agentem o servírování sestaveného FE z adresáře v konfiguraci
  (SPA cesty chráněné, /assets volně), aby D01 jen nastavil cestu.
- **F02 výsledek TESTY:** 18 testů, všechny červené ze správného důvodu. Agent je nemohl ověřit
  dočasnou implementací (zamítla to kontrola oprávnění), proto implementátor smí zjevně chybný test
  opravit se zápisem do decisions-log.

## 2026-12-06 B02 výsledek TESTY

- **Výsledek:** 72 nových červených testů ze správného důvodu, AK-01 celé proti Keycloaku z compose
  (formulář přihlášení, callback, /api/me), logout ověřen proti Keycloaku.
- **Otevřené otázky agenta:** Q-B02-1 (po přihlášení vždy na /), Q-B02-2 (odhlášení jen smaže cookie),
  Q-B02-3 (X-Forwarded-Proto z gateway).
- **Rozhodnutí hlavního agenta:** implementace B02 počká, až skončí review F02. Instalace balíčků
  mění kořenový lockfile a sjednocení workspaces by agentovi ve frontend/ přesunulo node_modules.

## 2026-12-06 F02 SCHVALENO, workspaces, B02 IMPLEMENTACE, F03 TESTY

- F02 review kolo 1 SCHVALENO; reviewer mutačně ověřil testy (7 mutací, každá shodí aspoň jeden test).
  Doporučení (výběr textu otevře detail, přetečení při 1024 px s 63znakovou subdoménou) přesunuta
  hlavním agentem do F04, kde se vzor tabulky opakuje.
- Hlavní agent sjednotil npm workspaces na jeden lockfile; ověřeno: FE 87/87, BE 40 zelených + 72
  očekávaně červených testů B02.
- Drobnost: záznamy B02 v decisions-log se dostaly do commitu F02 (sdílený soubor), obsah se nemění.

## 2026-12-06 F03 TESTY hotovo, IMPLEMENTACE

- **Výsledek TESTY:** 58 testů červených ze správného důvodu; agent si v dočasném testu ověřil, že jsou
  splnitelné (limit 500 znaků v MUI poli, upload, XHR přes MSW). Navrhl rozhraní komponenty výsledku
  pro F04 a zapsal ho do decisions-log.

## 2026-12-06 B02 IMPLEMENTACE hotovo, review kolo 1; B03 TESTY

- **B02 výsledek:** 112/112 testů beze změny testů, přihlášení a odhlášení přes Keycloak ověřeno
  v prohlížeči. Agent doplnil kontrakt o X-Portal-Request u POST /auth/logout (FE ho už posílal).
- **Prompt reviewer B02:** důraz na bezpečnost (cookie, CSRF, X-Forwarded-Proto, open redirect,
  traversal v /assets, dev-login v produkci), mutační ověření testů.
- **B03 TESTY souběžně s review B02:** soubory odděleně pod backend/src/checks/ a test/checks*, aby
  šly commitnout po ticketech.

## 2026-12-06 B03 TESTY hotovo

- **Výsledek:** 72 testů červených ze správného důvodu, nedostupná DB simulovaná skutečným klientem na
  portu 1, ne mockem. Volba knihovny yauzl ověřená ve scratch na fixturách testů.
- **Zjištěno:** souběžné běhy integračních testů (implementátor B03 a reviewer B02) si přes TRUNCATE
  mazaly data ve sdílené testovací DB. **Rozhodnutí hlavního agenta:** BE práce, která spouští testy,
  poběží sekvenčně; v B03 implementaci harness dostane vlastní DB pro každý běh, aby to šlo i souběžně.

## 2026-12-06 B02 SCHVALENO a doladění; F03 IMPLEMENTACE, review kolo 1

- **B02 review kolo 1 SCHVALENO**, 22 mutací, 5 přežilo. Hlavní agent z doporučení vybral ta, která
  jsou skutečné chyby, a poslal je k doladění: v produkci brát spojení jako HTTPS (TLS končí na NPM,
  Envoy může X-Forwarded-Proto přepsat a cookie by ztratila `__Host-`), `GET /assets/` vrací 500,
  callback se session vrací 400; doplnit testy pro dvě přeživší mutace. K tomu izolovaná testovací DB
  pro každý běh.
- **F03 výsledek IMPLEMENTACE:** 145/145 testů beze změny testů; posun linky podle odeslaných bajtů
  ověřen agentem proti zpomalenému serveru ve scratch (MSW to neumí).

## 2026-12-06 B02a hotovo, review; B03 IMPLEMENTACE

- **B02a výsledek:** všech 8 bodů, každá oprava začala testem, který chybu ukázal (9 červených před
  opravou). Agent odmítl pojmenovat login cookie podle `state` (hromadění cookie, hlavička nad 16 kB
  končí v Node 431) a místo toho drží v jedné cookie nejvýš 3 rozpracovaná přihlášení.
- Integrační testy mají vlastní DB a bucket pro každý běh; dva souběžné běhy ověřeny.
- Review B02a a implementace B03 běží souběžně (díky izolaci DB).

## 2026-12-06 F03 review kolo 1: SCHVALENO

- Reviewer ověřil posun linky podle bajtů vlastním zpomaleným serverem v obou prohlížečích a zachytil,
  že prohlížeč v multipartu posílá konce řádků jako `\r\n` (500znakový popis dorazí s 508 znaky).
  Hlavní agent to zapsal do kontraktu a ticketu B07, než se B07 začne implementovat.
- Mezery v testech (6 přeživších mutací) a drobnosti přesunuty do F04, kde se komponenta znovu používá.

## 2026-12-06 B03 IMPLEMENTACE hotovo, review; F04 TESTY; B04 TESTY

- **B03 výsledek:** 199/199 testů, testy beze změny. ZipArchive připravený pro B07 (proudové čtení
  s kontrolou skutečné velikosti).
- **Prompt reviewer B03:** útočné archivy (zip bomb, ZIP64, cesty, Unicode, symlinky, šifrování),
  vlastní zlé archivy ve scratch, mutační ověření.
- Souběžně F04 TESTY (včetně mezer v testech převzatých z review F02 a F03) a B04 TESTY.

## 2026-12-06 B04 TESTY hotovo

- **Výsledek:** 96 červených ze správného důvodu, 17 zelených hlídá už platné 404. Agent zjistil, že
  supertest normalizuje `..` a `%2e%2e` už před odesláním, takže testy traversalu posílají požadavek
  přes `node:http` (jinak by testovaly nic).
- **Rozhodnutí hlavního agenta:** implementace B04 počká na commit B02a a B03 (sahá do app.module
  a SiteMiddleware, které jsou v review).

## 2026-12-06 B02a review: SCHVALENO

- Reviewer v izolovaném compose projektu zkrátil životnost tokenu přes admin API Keycloaku a ověřil
  otevřenou otázku Q-B02-5 (prošlý id_token_hint funguje). Upozornil, že produkční režim „vždy HTTPS“
  by rozbil lokální běh image po HTTP (D01).
