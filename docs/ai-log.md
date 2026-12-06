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

## 2026-12-06 F04 TESTY hotovo, IMPLEMENTACE

- **Výsledek TESTY:** 47 červených (42 detail, 5 doplňků z review F02/F03), pojistky nad kódem F03
  zelené. Ověřit testy dočasnou implementací agentovi zablokovalo oprávnění; rizikové testy (dialog MUI,
  počty buněk) smí implementátor opravit se zápisem.
- Otázky Q-F04-1 a Q-F04-2 hlavní agent převedl do ticketů B08 a B09 jako požadavek na backend.

## 2026-12-06 B03 review kolo 1: VRACENO; B04 IMPLEMENTACE

- **Nález blokující (reviewer, naměřeno):** archiv pod 1 GB s 3 miliony prázdných .js (272 MB) shodí
  Node na nedostatek paměti už při kontrole; 1 milion položek projde a B07 by nahrával milion objektů.
  Testy implementátora to nemohly zachytit, protože limit počtu položek zadání vůbec nezná.
- **Rozhodnutí hlavního agenta (čeká na Jana):** nový limit `MAX_ARCHIVE_ENTRIES` (výchozí 20 000)
  hlášený jako K2; řídicí znaky a cesty nad 1000 B jako K6 (Garage je jinak odmítne až při zápisu
  nebo mazání); duplicitní cesty jako K6; `.env*` platí i pro složky (únik tajemství).
- Mutační zkouška reviewera: 33 ze 43 mutací zabito, chybějící testy doplní oprava.
- Implementace B04 běží souběžně s opravou B03 (různé moduly; app.module sdílený, commit se rozdělí).

## 2026-12-06 F04 IMPLEMENTACE hotovo, review; F05 TESTY

- **F04 výsledek:** 202/202 testů. Jeden test opraven se zdůvodněním (hledal text přes hranici prvku,
  což odporuje mono pro subdoménu podle design.md). Přetečení 63znakové subdomény při 1024 px vyřešeno
  zalomením.
- **Prompt reviewer F04:** posoudit, jestli oprava testu není uvolnění; přístupnost dialogu.

## 2026-12-06 B04 IMPLEMENTACE hotovo, review

- **Výsledek:** 362/362 integračních testů, testy beze změny. Agent našel dvě chování SDK a Garage,
  která testy odhalily: chyba proudu v obalu kontrolního součtu SDK shodí proces (vypnuto na
  WHEN_REQUIRED, požadavek se ruší přes abortSignal) a dávkové DeleteObjects v Garage padá celé na
  jediném klíči s řídicím znakem.
- **Prompt reviewer B04:** veřejný povrch obsluhy prototypů, únik stack trace při výpadku S3 nebo DB,
  ověřit tvrzení o pádu procesu kvůli SDK.

## 2026-12-06 B03 oprava hotova, review kolo 2; B05 a B06 TESTY

- **B03 oprava:** 3 miliony položek teď vrátí K2 při 123 MB RSS místo pádu. Nový test čtení obsahu
  odhalil chybu v knihovně yauzl 3.4.0 (promise varianta volá špatnou funkci), obejita.
- Agent rozšířil „K5 pro složky“ ze `.env*` na všechny vzory (doslovné čtení SVC-01); čeká na Jana.
- Souběžně TESTY pro B05 a B06 (nové moduly, vlastní DB).

## 2026-12-06 B05 TESTY hotovo, IMPLEMENTACE

- **Výsledek TESTY:** 56 testů, 39 červených (chybí routy), 17 zelených pojistek (401 brány, zápis do
  historie 404/405). AK-18 ověřeno s hranicemi měsíce v pražském čase i kontrolním dotazem v UTC.
- Agent upozornil na kolaci DB `en_US.utf8` (řazení `demo1` před `demo-b`, jinak než FE) a na
  BigInt velikosti. Otázky Q-B05-1 až 3 čekají na Jana.

## 2026-12-06 F05 TESTY hotovo

- **Výsledek:** 46 červených testů. Agent je ověřil proti dočasné implementaci a vložením typických
  chyb (měsíc v UTC, „Do“ bez posledního dne, +24 h přes přechod času), pak ji vrátil na kostru.
- **Rozhodnutí hlavního agenta:** implementace F05 počká na commit F04, protože musí rozšířit
  `HistoryTable` z F04 o volitelný sloupec Subdoména (DRY, ne druhá tabulka).

## 2026-12-06 B06 TESTY hotovo, IMPLEMENTACE

- **Výsledek TESTY:** 27 červených (kostra hází Not implemented). Testy ověřují doručení do Mailpitu,
  TLS přihlášení pro Gmail proti SMTP stubu, timeouty, escapování `<!channel>` ve Slacku a že heslo
  SMTP ani URL webhooku nejsou v logu. Ověřit testy dočasnou implementací v repu agentovi zablokovala
  bezpečnostní kontrola; ověřoval jen dílčí chování skriptem ve scratchpadu.
- Nová proměnná `NOTIFICATION_TIMEOUT_MS` (výchozí 5000). Otázky Q-B06-1, Q-B06-2 čekají na Jana.

## 2026-12-06 B05 IMPLEMENTACE hotovo, review

- **Výsledek:** 56/56 testů B05, celkem 419/446 (červené jen B06, implementace běží). Testy beze změny.
  Kolace DB vyřešena řazením v JS po kódových bodech; `Date` přijme `2026-11-31`, proto zpětná kontrola.
- **Prompt reviewer B05:** shoda s tím, co čeká FE, a pokud je čas, FE proti skutečnému backendu.

## 2026-12-06 B06 IMPLEMENTACE hotovo, review

- **Výsledek:** 446/446 integračních testů, testy B06 beze změny. Agent zjistil, že undici by při
  chybné URL webhooku dal celou URL i s tokenem do chybové hlášky, a hlášky před logováním čistí.
- **Prompt reviewer B06:** testy nebyly ověřené proti referenční implementaci, posoudit je přísně;
  injection CRLF do hlaviček e-mailu, escapování Slacku, úniky tajemství.

## 2026-12-06 B05 review: SCHVALENO

- Reviewer ověřil FE proti skutečnému backendu (Vite s proxy, bez MSW): seznam i detail se shodují.
  V logu Postgresu našel, že Prisma `distinct` čte celou tabulku historie. Mutace výběru aktuální
  verze přežila (shoda v testovacích datech). Doporučení přesunuta do B07, B08, F05.
- Commit B05 počká na B03 a B04: sdílí `app.module.ts`, commity jdou v pořadí závislostí.

## 2026-12-06 B03 review kolo 2: VRACENO

- **Nález blokující 1 (reviewer, naměřeno):** V8 počítá hash řetězců nad 16 383 znaků jen z délky,
  takže kontrola duplicit přes `Set` je pro dlouhá jména kvadratická. 68 MB ZIP zablokuje portál
  na 30 s, 459 MB ho shodí. Limit počtu položek z kola 1 to neomezí, jméno může mít 64 kB.
- **Nález blokující 2:** U+FFFE a U+FFFF projdou K6, ale Garage s nimi v DeleteObjects vrátí
  MalformedXML. Oprava z kola 1 tedy chybu, kterou měla zavřít, zavřela jen zčásti.
- **Rozhodnutí hlavního agenta:** jméno nad 1000 B se hlásí hned při čtení zkráceně a dál se nedrží;
  strop velikosti centrálního adresáře podle počtu položek; odmítat vše mimo XML 1.0 Char.
  Stejnou množinu znaků musí odmítat i B04 (zapsáno pro review B04).
- Kolo 3 je poslední, které může review vrátit.

## 2026-12-06 B04 review kolo 1: VRACENO

- **Nález blokující (reviewer, reprodukováno):** návštěvník, který zavře spojení dřív, než S3 vrátí
  objekt, nechá v poolu SDK navždy obsazený socket. Po ~50 takových požadavcích (stačí běžné
  odcházení ze stránky) visí obsluha všech prototypů i nasazení. Testy implementátora to nemohly
  zachytit, nikde nepřerušovaly spojení.
- Reviewer potvrdil tvrzení implementátora o pádu procesu kvůli výchozímu checksumu SDK samostatným
  skriptem. Dále: chybí timeouty S3 (nasazení může viset navždy), pozdní chyba proudu shodí proces.
- **Rozhodnutí hlavního agenta:** kontrola znaků klíče (vše mimo XML 1.0 Char) v jednom souboru
  `storage/key-chars.ts`, používá ji B04 i K6 v B03. Charset utf-8 u textových typů ponechán
  (nesoulad s AK-28 u HTML v jiném kódování, do protokolu). D01 `replicas: 1`.

## 2026-12-06 B06 review: SCHVALENO, doladění B06a

- Reviewer ověřil v surové zprávě v Mailpitu, že CRLF v subdoméně nevytvoří hlavičku Bcc. Našel, že
  při Gmailu na 587 bez `requireTLS` by MITM mohl odstranit STARTTLS a heslo šlo otevřeně, a že redakci
  tajemství z logu žádný test nehlídá (mutanty bez redakce přežily).
- **Rozhodnutí hlavního agenta:** doporučení nejsou drobnosti (bezpečnost hesla, neomezené čekání
  nasazení na SMTP), proto doladění hned, ne až v B07.

## 2026-12-06 F04 review: SCHVALENO, commit

- Reviewer posoudil opravu testu implementátorem jako oprávněnou (nový test je přísnější, ne uvolnění)
  a zjistil, že `closeAfterTransition={false}` je nutné hlavně kvůli jsdom (nevyvolá `transitionend`),
  v prohlížečích ověřil, že nic nerozbije. Pozor, decisions-log uvádí 225 ms, přechod MUI má 195 ms.
- Měřil vzhled přes computed style proti design.md. Mutační zkouška 43/57, mezery přesunuty do F05.

## 2026-12-06 B06a doladění hotovo

- Všech 8 oprav začalo padajícím testem. Testy přihlášení teď běží přes skutečné TLS (certifikát
  generovaný při běhu, žádný klíč v repu). Nově odhalená chyba: chyby z undici jsou pod Jestem z jiného
  realmu, `instanceof Error` selhal a důvod v logu chyběl (opraveno `util.types.isNativeError`).
- **Rozhodnutí hlavního agenta:** B06 bylo schválené, doladění vzniklo z jeho doporučení a je pokryté
  testy, další kolo review se nespouští. Commit po B03 a B04 (sdílí config.ts a package.json).

## 2026-12-06 B03 oprava kola 2 hotova, review kolo 3

- Archivy reviewera (68 až 984 MB) teď dostanou K2 za 2 až 6 ms při RSS do 93 MB, nejhorší archiv
  v rozpočtu běží 2,3 s asynchronně a event loop blokuje nejvýš 4 ms. Kontrola znaků sjednocena
  přes `storage/key-chars.ts` z B04.
- Velikost centrálního adresáře hlášená jako K2, ne K1 (archiv je platný ZIP, odmítá se kvůli
  zdrojům). Offset adresáře se bere z interního API yauzl, hlídá ho test.

## 2026-12-06 F05 IMPLEMENTACE hotovo, review

- **Výsledek:** 262/262 FE testů, testy F05 prošly napoprvé bez úprav. Doplňky z review F04 opraveny
  s novými testy, každý ověřen ručně vloženou mutací.
- Agent odmítl `role="status"` pro výsledek akce (rozbil by existující test kvůli ještě neodpojenému
  detailu) a použil `aria-live` s přesunem fokusu.
- **Prompt reviewer F05:** ověřit, že parametry z FE přijme skutečný backend B05.

## 2026-12-06 B04 oprava kola 1 hotova, review kolo 2

- 524/524. Dva klienti S3 (zápis a čtení) s timeouty, aby pomalí návštěvníci nezablokovali nasazení.
  Agent sám našel vadný vlastní test (procházel i bez timeoutu, protože za chybu bral vypršení
  limitu testu) a opravil ho. Upravil jeden existující test (writtenKeys teď obsahuje i selhaný klíč),
  zapsáno v decisions-log.

## 2026-12-06 F05 review: SCHVALENO, commit; F05a

- Reviewer vložil data AK-18 včetně záznamů přesně na hranicích měsíce do DB skutečného backendu
  a ověřil FE proti němu. Zjistil, že test „hláška zůstane vidět“ prochází i s mutací, kterou
  implementátor v decisions-log uvedl jako zabitou (test kontroluje dřív, než React překreslí).
  Chromium posílá hodnotu pole data po každé číslici roku, rok 0020 pak backend odmítne a ukáže
  technickou hlášku.

## 2026-12-06 B03 review kolo 3: VRACENO, ticket puštěn podle procesu

- **Nález blokující:** stejná třída jako v kole 2. Oprava uzavřela velkou odpověď jen pro jména nad
  1000 B; JSON escapuje řídicí znak na 6 znaků, takže 20 000 kratších jmen dá 70 000 chyb a
  proces přes 1 GB RSS (pod cgroup 1 GB OOM kill).
- Reviewer proti lokální Garage změřil, že LMDB omezuje klíč na 511 B (472-479 B nejde smazat).
- **Rozhodnutí hlavního agenta:** po třetím vrácení se ticket pouští; nálezy převzal B07 jako
  povinnou část (odpověď 422 se skládá právě tam), blokující nález s limitem 100 chyb.
- Poznatek pro protokol: každé kolo review B03 našlo novou cestu ke stejné třídě chyb (vyčerpání
  zdrojů škodlivým archivem), kterou testy psané podle zadání nemohly zachytit.

## 2026-12-06 F05a doladění hotovo, commit

- 271/271 FE testů. Agent v Chromiu přes Playwright potvrdil, že pole data opravdu posílá rok po
  číslicích. Narazil na nástrahu React 19 (inline callback ref se volá při každém překreslení a bral by
  fokus zpět) a pokryl ji testem. Bez dalšího review: schválený ticket, opravy pokryté testy a mutacemi.

## 2026-12-06 B04 review kolo 2: SCHVALENO; commity B03 až B06

- Reviewer změřil, že 200 nečtoucích spojení na velký soubor vyřadí obsluhu všech prototypů a od
  ~170 zahltí i samotnou Garage, takže oddělený čtecí klient nasazení nechrání, jak tvrdil
  decisions-log. Plná oprava v aplikaci není možná (limit spojení patří na Gateway).
- **Rozhodnutí hlavního agenta:** riziko přijato (školní prototyp, malý tým, zadání nemá NFR na
  odolnost), do runbooku D01; částečné zmírnění v B04a.
- B03 až B06 vznikaly souběžně ve sdílených souborech. Commity rozděleny po řádcích (git
  update-index s mezilehlými verzemi souborů), aby každý commit nesl jen svůj ticket.

## 2026-12-06 B04a doladění hotovo, commit

- 530/530. Nová proměnná `SERVING_IDLE_TIMEOUT_MS` (limit nečinnosti, ne celkový čas: test s pomalým
  čtenářem hlídá, že pozastavené stahování projde). Čtecí klient S3 bez opakování. Agent sám opravil
  tvrzení v decisions-log, které review vyvrátilo. Mutační zkouška 7/7. Bez dalšího review.

## 2026-12-06 B07 TESTY hotovo; B07 IMPLEMENTACE, B08 a B09 TESTY

- **Výsledek B07 TESTY:** 88 červených (nahrání, převzaté nálezy B03, historie). Test dostupnosti
  přes HTTP stub, selhání zápisu historie (SVC-08) vyvolané triggerem v DB, ověřený úklid dočasného
  souboru. Agent opravil úklid testovacího bucketu (klíč se zakázaným znakem by rozbil celý běh).
  Navrhl rozhraní DeployService pro B08 a B09. Otázky Q-B07-1 až 3 čekají na Jana.
- **Rozhodnutí hlavního agenta:** testy B08 a B09 se píšou souběžně s implementací B07 proti
  navrženému rozhraní (jen nové soubory), aby se zkrátila kritická cesta.

## 2026-12-06 B09 TESTY hotovo

- **Výsledek:** 35 testů, 33 červených (chybí route), 2 pojistky. Prototyp s 1203 objekty, souběh
  smazání a nové verze přes zdržení skutečného StorageService.
- **Odmítnutý pokyn hlavního agenta:** prompt požadoval „e-mail při neúspěchu“ smazání. Subagent to
  nepřevzal, protože ticket, UC-04 4a i AK-26 e-mail u smazání nepředepisují (SVC-07 následuje jen po
  SVC-06). Hlavní agent ověřil v T5 a souhlasí: chyba byla v promptu.
- Implementace B09 počká na DeployService z B07. Otázky Q-B09-1, Q-B09-2 čekají na Jana.

## 2026-12-06 B08 TESTY hotovo

- **Výsledek:** 49 testů, příprava jde přes endpointy B07, proto zatím padají všechny na přípravě.
  Agent důvod pádu ověřil dočasnou přípravou přes seed a vrátil ji: 47 padá na chybějící route,
  2 pojistky (401, 403) procházejí. Otázka Q-B08-1 (souběžné návraty na různé verze) čeká na Jana.
- Implementace B08 počká na DeployService z B07.

## 2026-12-06 D01 IMPLEMENTACE (dřív, než plán předepisuje)

- **Rozhodnutí hlavního agenta:** D01 závisí podle plánu na B09, ale Dockerfile, manifesty a runbook
  na logice nasazení nezávisí. Spuštěno souběžně s B07, seznam proměnných se dorovná po B09.
- **Prompt:** infrastruktura Jana jen ke čtení (konvence Gateway a NPM), nic neaplikovat; ověření
  `kubectl apply --dry-run=client` přes kubectl v dockeru bez přístupu ke clusteru.

## 2026-12-06 B07 IMPLEMENTACE hotovo; review B07 a implementace B08 souběžně

- **Výsledek:** 627/707, červené jen testy B08 a B09 ve fázi TESTY. Jeden test opraven se
  zdůvodněním (mez velikosti JSON nepočítala s escapováním řídicích znaků na 6 znaků). Ruční ověření:
  skutečný ZIP, obsluha přes Host, NEDOSTUPNOST s e-mailem v Mailpitu.
- Agent upozornil, že souběžná nahrání verzí téhož prototypu se neřadí. **Rozhodnutí hlavního
  agenta:** zámek změn prototypu zavede B08 (potřebuje ho kvůli Q-B08-1) pro všechny akce, s testem
  na souběh nahrání. Review B07 běží souběžně a o zámku ví.

## 2026-12-06 B08 IMPLEMENTACE hotovo; B09 IMPLEMENTACE a review B08

- **Výsledek:** 675/708, červené jen B09. Nový test souběhu dvou nahrání verzí před zámkem spadl
  (SVC-06 vrátil ukazatel na v2, ačkoli v4 prošla), po zámku prošel. Zámek je advisory lock Postgresu
  na samostatném spojení; agent zdůvodnil, proč ne zámek v paměti, řádkový zámek ani zámek v transakci
  Prisma. Otázka Q-B08-2 (čekání na zámek bez limitu) čeká na Jana.

## 2026-12-06 D01 IMPLEMENTACE hotovo

- Image 779 MB, běží jako 1000:1000 s read-only root FS, `tini` jako PID 1, migrace při startu.
  Compose profil `app` ověřen Playwrightem přes Keycloak včetně UC-01; AK-23 v kontejneru.
- Agent vyřešil rozdíl issueru (Keycloak na `localhost:8080` z prohlížeče, ale ne z kontejneru)
  pomocným kontejnerem, který sdílí síť aplikace.
- **Neověřeno:** `kubectl apply --dry-run=client` bez clusteru nefunguje; kontrolu přes kubeconform
  oprávnění zamítlo a agent ji neobcházel. Hlavní agent to přijal jako odchylku od AK 3 (Jan spustí
  `--dry-run=server` podle runbooku). Otázky Q-D01-1 až 4 čekají na Jana.

## 2026-12-06 B09 IMPLEMENTACE hotovo; review B09 a D01

- **Výsledek:** celá integrační sada 708/708, testy beze změny. Hlavní agent upřesnil v api.md
  `DeployResult.url` podle Q-B09-1 (jen text kontraktu, kód se nemění).

## 2026-12-06 B07 review kolo 1: VRACENO

- **Nález blokující 1 (reviewer, v Chromiu i Firefoxu):** limit 100 chyb změnil tvar odpovědi 422, ale
  api.md zůstal beze změny a FE počítá položky pole: 151 chyb ukáže jako „101 chyb“. Testy BE i FE
  každý zvlášť prošly, nesoulad je vidět jen proklikem přes celý stack.
- **Nález blokující 2:** bez zámku z B08 dvě souběžná nahrání verzí rozbijí stav (A vidí obsah B,
  obnova A přepíše B, v DB zůstane neúspěšná verze). Na stromu se zámkem B08 ověřeno jako opravené.
- **Rozhodnutí hlavního agenta:** odpověď 422 dostane pole `total` (FE nemusí parsovat text souhrnu),
  oprava BE a FE souběžně; commity B07 a B08 půjdou hned po sobě. Dále timeout HTTP serveru pro 1 GB
  upload, rozlišení chyby úložiště a DB v historii, úplná obnova při selhání SVC-06.

## 2026-12-06 D01 review: SCHVALENO

- První proklik celé aplikace v kontejneru (UC-01 až UC-04 přes Keycloak), produkční režim ověřen
  v kontejneru se stejnými omezeními jako pod (`__Host-` cookie, https redirect_uri). Reviewer srovnal
  manifesty s konvencemi ski-net a našel 11 doporučení, hlavně do runbooku.
- **Pozor (zaznamenáno pro Jana):** reviewer při úklidu svých testovacích dat v lokální dev DB dočasně
  vypnul trigger `HistoryEntry_append_only` a smazal své záznamy historie, pak trigger zapnul. Šlo jen
  o data, která sám vytvořil, ale je to obejití pojistky; reviewer to v reportu uvedl.

## 2026-12-06 B09 review: SCHVALENO

- Reviewer ověřil AK-15, AK-16, AK-26 v UI proti skutečnému backendu v obou prohlížečích a stahování
  30 MB souboru během smazání. Našel, že `DELETE` s `Content-Type: text/plain` a tělem se simulací
  smaže prototyp naostro (tělo se ignoruje). FE to nepostihne, ale u destruktivní akce jde o past pro
  jiné klienty API. Doladění B09a po dokončení oprav B07 a review B08.

## 2026-12-06 B07 oprava FE hotova

- 280/280 FE testů. FE agent upozornil na hranici 101 chyb (100 + souhrn „a další 1 chyba“ nejde od
  běžné chyby rozlišit podle `file: null`). **Rozhodnutí hlavního agenta:** souhrn až při 2 a více
  vynechaných chybách, posláno BE agentovi.

## 2026-12-06 B08 review: SCHVALENO

- Reviewer s vlastním Postgresem (max_connections=25) ukázal, že 24 souběžných návratů téhož prototypu
  vyčerpá spojení DB a shodí i čtení a obsluhu prototypů; dále že SIGTERM během změny nechá ukazatel
  na neotestované verzi bez záznamu v historii. Zadání odolnost neurčuje, proto jen doporučení;
  hlavní agent je zařadil do doladění B08a.

## 2026-12-06 B07 oprava BE hotova, review kolo 2; D01a

- 727/727. Agent ověřil zámek B08 vypnutím v kopii (oba nové testy souběhu i test B08 padly).
  Sám přidal rozlišení poškozeného archivu (dřív se vydával za chybu úložiště). Odchylka od zadání
  hlavního agenta: když se nevrátí ukazatel, nová verze se nemaže (smazání by subdoménu nechalo
  vracet 404); Q-B07-5 čeká na Jana.
- D01a (runbook, manifesty, image) běží souběžně s review B07, soubory se nepřekrývají.

## 2026-12-06 D01a doladění hotovo

- Agent nad rámec review změnil `imagePullPolicy` na `Never` (bez registry by `IfNotPresent` zkoušel
  Docker Hub); hlavní agent přijímá, plan.md uváděl `IfNotPresent`. Postup při selhané migraci (P3009)
  ověřil lokálně na scratch DB. Smazání npm a yarn z runtime image místo neušetřilo (leží v základní
  vrstvě), jen je skrylo. Otázka Q-D01-5 (wildcard certifikát bez pluginu WEDOS) čeká na Jana.
- Šetrné ukončení (grace 120 s) začne platit až s B08a.

## 2026-12-06 B07 review kolo 2: SCHVALENO; commity B07-B09 a D01

- Reviewer ověřil hranice 101/102 chyb v UI v obou prohlížečích a odchylku Q-B07-5 posoudil jako
  souladnou se SVC-06 („stav opraví správce“), ověřeno triggerem.
- **Odchylka od procesu:** B07, B08 a B09 vznikaly postupně ve stejných souborech (`DeployService`,
  `DeployController`) bez mezilehlých commitů, protože B08 a B09 se implementovaly během review B07.
  Rozdělit je po řádcích nejde, jsou proto v jednom commitu. Ponaučení: ticket, který staví na
  sdílené službě jiného ticketu, implementovat až po commitu té služby.

## 2026-12-06 B08a/B09a hotovo, commit; Q01

- 771/771 (+44 testů). SIGTERM ověřen v kontejneru: rozběhnuté nahrání doběhlo a zapsalo se do
  historie, nová změna dostala 503. Agent zjistil, že Nest volá `onModuleDestroy` dřív než
  `beforeApplicationShutdown`, takže zavírání DB a S3 přesunul do `onApplicationShutdown`, a že
  Postgres zrušené čekání na zámek bez `client_connection_check_interval` nepozná.
- **Rozhodnutí hlavního agenta:** bez dalšího kola review (doladění schválených ticketů, pokryté
  testy a mutacemi); globální filtr chyb ověří QE proklikem celé aplikace.

## 2026-12-06 Q01 QE: 30/30 AK PROSLO, nález N1

- Dva úplné běhy (Chromium, Firefox) od čistého stavu, přihlášení přes Keycloak, Slack přes stub.
  Mimo AK nález N1: po smazání FE zahodí `warnings`, uživatel nevidí chybějící záznam v historii
  (SVC-08). Žádný review ani test to nezachytil: BE vrací warning správně, FE testy smazání
  počítaly jen s úspěchem bez upozornění. 13 nesouladů procesu a aplikace pro protokol.
- **Rozhodnutí hlavního agenta:** opravný ticket Q01a (N1 a postřehy 1-5, 9, 10), postřehy 6-8, 11,
  13 neopravovat. plan.md opraven na `imagePullPolicy: Never`.

## 2026-12-06 Q01a hotovo; P01 protokol

- BE 809/809, FE 307/307. N1 opravena (upozornění po smazání), konkrétní hlášky S1, e-mail
  o nevzniklém prototypu bez mrtvého odkazu, Slack bez zdvojení s autorem „Jméno (login)“
  (Q-Q01a-1), návrat na původní adresu po přihlášení s ochranou proti otevřenému přesměrování.
- Bez dalšího review a QE kola: opravy jsou malé, každá s testem, který bez ní padal.
- Protokol `docs/protokol.md` sestavil hlavní agent, PDF přes `docs/protokol-pdf.py` (2 strany).
