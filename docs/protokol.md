# Protokol ověření prototypu: Portál prototypů

OMO, úkol 6 · tým Rožek, Šejnoha · repozitář `github.com/RozeJa/k8s-html-prototypes`, větev `feat/portal` · prosinec 2026

## 1. Prototyp a pokryté kroky TO-BE

Webová aplikace podle Ú5: NestJS + React, PostgreSQL, úložiště S3 (Garage), přihlášení přes Keycloak.
Lokálně se spustí jedním `docker compose --profile app up`, pro Kubernetes jsou připravené manifesty
a runbook. Pokrývá všechny požadavky s prioritou M a S (FR-01 až FR-18, UC-01 až UC-04, SVC-01 až
SVC-09), W (FR-19 až FR-21) ne. Odpověď na každou změnu nese seznam provedených kroků pojmenovaných
přesně podle úloh BPMN a UI je vypíše, takže je vidět, kterou část procesu aplikace provedla.

| Úloha nebo brána TO-BE | Kde v aplikaci |
|---|---|
| Nahrát archiv prototypu (Zhotovitel) | formuláře Nový prototyp a Nová verze |
| Zkontrolovat archiv a subdoménu, brána Kontroly prošly? | SVC-01, pravidla S1-S3 a K1-K6, všechny chyby najednou |
| Uložit archiv jako novou verzi | SVC-02, soubory do S3 pod `<id>/v<n>/` |
| Vybrat verzi k obnovení, Nastavit vybranou verzi jako aktuální | detail prototypu, SVC-03 |
| Potvrdit smazání, Smazat prototyp a uvolnit subdoménu | potvrzovací dialog, SVC-04 |
| Otestovat dostupnost na subdoméně, brána Prototyp dostupný? | SVC-05, HTTP GET na subdoménu a porovnání `index.html` |
| Obnovit předchozí stav, Poslat e-mail o chybě autorovi | SVC-06, SVC-07 |
| Zapsat změnu do historie, Odeslat notifikaci do Slacku | SVC-08 (historie s filtrem a souhrnem), SVC-09 |

Mimo aplikaci, jak určuje Ú5: Roztřídit požadavek (DMN), schválení obchodem s jeho branami a konec
Požadavek zamítnut.

## 2. Happy path a výjimky

Na konci vývoje prošel agent QE všechna akceptační kritéria v Chromiu i Firefoxu, oba běhy od čistého
stavu, přihlášení přes Keycloak, e-maily v Mailpitu, Slack přes stub, úložiště přes S3 API.
**AK-01 až AK-30: 30 prošlo, 0 neprošlo** (`docs/qe-report.md`, snímky v `docs/qe/`).

- **Happy path (UC-01 a UC-02, AK-02, AK-11):** `jnovak` založí `demo-klient` s archivem. Kroky
  Zkontrolovat, Uložit, Otestovat dostupnost (HTTP 200), Zapsat do historie a Odeslat do Slacku
  skončí OK a anonymní návštěvník vidí `index.html` na `demo-klient.<doména>`. Nová verze dostane
  číslo 3, subdoména hned vrací v3 a do Slacku jde odkaz, verze, autor a popis.
- **Výjimka: kontrola neprošla (UC-01 4a, AK-03, AK-07):** archiv s `.env` a `node_modules/` vrátí
  najednou tři chyby (K4, K5, K5). Subdoména a popis zůstanou vyplněné, nic se neuloží ani nezapíše.
- **Výjimka: nedostupnost s obnovou (AK-12, AK-22):** nová verze v3 se simulovanou nedostupností.
  Test dostupnosti dostane HTTP 500, obnova nechá aktuální v2 a smaže soubory v3, v historii je
  `NOVA_VERZE NEUSPECH`, autor dostane e-mail, Slack mlčí.
- Ověřené i další výjimky: chyba zápisu do úložiště (AK-27), chyba mazání (AK-26), souběh dvou
  uživatelů (409). Chyby se simulují jen se zapnutým `DEMO_FAULTS`.

## 3. AI nástroje a hlavní prompty

- **Claude Code** (model Claude Opus 5.5) jako hlavní agent: rozbor Ú5 a T4, plán, kontrakt API,
  17 ticketů, řízení subagentů, commity. Tým zadával cíle a rozhodoval otázky.
- **Subagenti** definovaní v `.claude/agents/`: `be-dev` a `fe-dev` (nejdřív režim TESTY, pak nová
  instance v režimu IMPLEMENTACE), `reviewer` (nezávislé review s prokliknutím a mutačními
  zkouškami), `qe` (proklik AK na konci). V prohlížeči pracovali přes Playwright.
- **Hlavní prompty** (zkráceně, všechny dispatche s výsledky v `docs/ai-log.md`):
  - tým: „Podle Ú5 a T4 napiš prototyp portálu pro správu verzí HTML prototypů. Vývoj dělají
    subagenti: nejdřív testy, pak implementace, pak review, které smí vrátit nejvýš třikrát, na
    konci QE proklik.“
  - hlavní agent → `be-dev`: „Ticket B03, režim TESTY. Testy musí padat ze správného důvodu
    (chybí implementace), ne kvůli chybě v testu.“
  - hlavní agent → `reviewer`: „Review B07, kolo 2. Ověř znovu scénáře z kola 1, proklikni FE proti
    skutečnému backendu v Chromiu i Firefoxu, mutační zkouška nad novými větvemi.“
  - hlavní agent → `qe`: „Projdi AK-01 až AK-30, přihlašuj se přes Keycloak. Výstup včetně sekce
    Nesoulady procesu a aplikace.“

## 4. Co jsme po AI ověřovali, opravovali a odmítli

**Ověřování.** Každý ticket test-first (testy musely nejdřív padat), pak review jiným agentem: testy,
typecheck, lint, proklik proti skutečnému backendu a mutační zkoušky (reviewer záměrně rozbije kód
a sleduje, jestli testy spadnou). Na konci 809 integračních testů BE proti skutečnému Postgresu
a Garage a 307 komponentových testů FE. Review vrátilo tickety celkem 7×.

**Opraveno** (vybrané nálezy, které testy psané podle zadání nezachytily):

- Kontrola archivu (B03) vrácena 3×: každé kolo našlo jinou cestu, jak archiv pod 1 GB vyčerpá
  paměť nebo CPU (3 miliony položek, dlouhá jména a kvadratický `Set` ve V8, 70 000 chyb
  v odpovědi). Přibyly limity, které zadání nezná (20 000 položek, 100 chyb v odpovědi).
- Návštěvník, který zavřel spojení, trvale obsadil socket k S3; po zhruba 50 takových návštěvách
  portál přestal odpovídat (B04).
- FE ukazoval 101 chyb místo 151, protože backend změnil tvar odpovědi bez změny kontraktu (B07).
- Restart podu během změny nechal aktuální neotestovanou verzi bez záznamu v historii (B08).
- Po smazání UI nezobrazilo upozornění, že záznam v historii chybí (SVC-08, našel až QE).

**Odmítnuto:**

- Tým odmítl návrhy AI na přihlášení přes Google (SSO je v požadavcích, proto Keycloak) a na image
  registry (na infrastruktuře není, image se importuje na uzly).
- Subagent odmítl chybný pokyn hlavního agenta posílat e-mail i při neúspěšném smazání: UC-04
  ani AK-26 ho nepředepisují, hlavní agent chybu v promptu uznal.
- Implementátor se zdůvodněním odmítl dva návrhy reviewera (`docker compose wait` by skryl chybu
  inicializace, složený cizí klíč by rozbil UUID).
- Každé rozhodnutí, které AI udělala bez podkladu v zadání, je v `docs/decisions-log.md`, otevřené
  otázky s předpokladem v `docs/open-questions.md`. Odchylka od procesu: B07 až B09 jsou jeden commit
  místo tří, protože vznikaly souběžně ve stejných souborech.

## 5. Nesoulady mezi procesem a aplikací

- **Schválení a triáž mimo aplikaci:** portál neví, jestli schválení proběhlo, kdokoli přihlášený
  změní i cizí prototyp. Subdoménu ze zprávy Rozhodnutí a subdoména zhotovitel opisuje, překlep
  založí jiný prototyp.
- **Chyba zápisu do úložiště:** model vede z Uložit archiv jen na test dostupnosti, aplikace test
  přeskočí a jde rovnou na obnovu a e-mail.
- **Smazání v modelu selhat nemůže.** Aplikace má neúspěšné smazání (AK-26) bez obnovy, bez e-mailu
  a bez koncové události a v historii výsledek `SMAZANI NEUSPECH`, který model nezná.
- **Koncová událost „obchod informován“ není zaručená:** selhání Slacku změnu nevrací ani neopakuje
  (AK-17). Selhání zápisu historie je jen upozornění (SVC-08), metriky z historie tedy mohou být
  neúplné; neprošlé kontroly se nezapisují vůbec, jejich podíl nejde změřit.
- **Obnova** maže i soubory neúspěšné verze, model u ní uvádí jen zápis do historie.
- **Navíc oproti zadání:** souběžné změny jednoho prototypu se řadí (FR-21 má prioritu W), limity
  archivu (počet položek, délka cesty) zadání nezná.
- **Kódování:** obsah se servíruje s `charset=utf-8`, HTML v jiném kódování se zobrazí špatně.
- **Lokální ověření** testuje dostupnost přímo na aplikaci bez DNS, TLS a proxy; ty ověří až
  nasazení podle runbooku.
