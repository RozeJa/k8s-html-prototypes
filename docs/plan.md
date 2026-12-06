# Plán prototypu

## Co stavíme

Portál prototypů podle `zadani/T5-analyticke-zadani.md`: všechny požadavky s prioritou M a S, nic z W
(FR-19 až FR-21). Pokrývá dráhu „Portál prototypů“ modelu TO-BE celou a z dráhy „Zhotovitel“ úlohy
Nahrát archiv, Vybrat verzi k obnovení a Potvrdit smazání. Triáž a schválení obchodem jsou mimo
aplikaci, jak říká zadání.

## Architektura

```
prohlížeč ──► portal.<doména>   ─┐
návštěvník ─► <sub>.<doména>   ─┤  jeden kontejner NestJS
                                 ├─ /auth/*      OIDC přihlášení (Keycloak), session v šifrované cookie
                                 ├─ /api/*       REST, viz api.md
                                 ├─ /*           sestavený React (jen na portal host)
                                 └─ jiný host    obsluha prototypů: Host -> prototyp -> S3 <id>/v<n>/<cesta>
                                       │
              PostgreSQL ◄─────────────┼────────► S3 (Garage)
              Keycloak (OIDC) ◄────────┤
              SMTP (Gmail) ◄───────────┤  prázdná konfigurace = jen log
              Slack webhook ◄──────────┘  prázdná konfigurace = jen log
```

- **Jedna služba** (NFR-07). Rozlišení podle Host: `PORTAL_HOST` je portál, `<label>.<PROTOTYPE_DOMAIN>`
  s jedním labelem je prototyp, cokoli jiného 404.
- **Nasazení je synchronní** v rámci jednoho HTTP požadavku (T5 kap. 6). Odpověď nese seznam
  provedených kroků pojmenovaných podle úloh BPMN, FE z něj vykreslí průběh. Tím je v UI vidět, kterou
  část procesu aplikace provedla.
- **Test dostupnosti** (SVC-05) jde na `https://<sub>.<doména>/` stejnou cestou jako návštěvník.
  Lokálně a v testech lze nastavit `AVAILABILITY_CHECK_BASE_URL`: požadavek pak jde na tuto adresu
  s hlavičkou `Host: <sub>.<doména>`.
- **Simulace chyb** (AK-12, 13, 22, 26, 27). Při `DEMO_FAULTS=true` přijímají akce parametr `simulate`
  (`NEDOSTUPNOST`, `CHYBA_ZAPISU`, `CHYBA_MAZANI`) a FE ho nabídne ve formuláři. Bez příznaku API
  parametr odmítne. Simulace jde co nejvíc skutečnou cestou: nedostupnost = obsluha prototypu vrací
  pro danou subdoménu po dobu požadavku 500, chyba zápisu a mazání = adaptér úložiště vyhodí chybu.
- **Bezpečnost.** Prototypy jsou cizí HTML na sesterských subdoménách portálu (same-site). Proto:
  session cookie `__Host-` (v produkci), host-only, `HttpOnly`, `SameSite=Lax`, a každý měnící požadavek
  na `/api` musí nést hlavičku `X-Portal-Request: 1` (vynutí CORS preflight, který portál nepovolí).
  Archiv se nikdy nespouští ani nerozbaluje na disk mimo dočasný soubor, soubory jdou proudem do S3.
- **Přihlášení.** Obecný OIDC klient (authorization code + PKCE) proti Keycloaku. Realm `prototypy`,
  jeho konfigurace bez účtů je v `deploy/keycloak/` a jde i do produkce. Lokálně Keycloak v dockeru
  s tímto realmem a navíc testovacími účty, které do produkce nejdou. Pro integrační testy `AUTH_DEV_LOGIN=true`
  zpřístupní `/auth/dev-login`, aplikace odmítne nastartovat, když je zapnutý spolu s `NODE_ENV=production`.

## Konfigurace (NFR-07)

Vše proměnnými prostředí, validace při startu. Úplný seznam s výchozími hodnotami v `.env.example`
(vznikne v B01). Mimo jiné: `PROTOTYPE_DOMAIN`, `PORTAL_HOST`, `DATABASE_URL`, `S3_*`, `OIDC_*`,
`SESSION_SECRET`, `SMTP_*`, `SLACK_WEBHOOK_URL`, `RESERVED_SUBDOMAINS`, `ALLOWED_EXTENSIONS`,
`MAX_ARCHIVE_BYTES`, `AVAILABILITY_CHECK_BASE_URL`, `AVAILABILITY_TIMEOUT_MS`, `DEMO_FAULTS`,
`AUTH_DEV_LOGIN`. Lokálně `PROTOTYPE_DOMAIN=proto.localhost` (Chrome i Firefox směrují `*.localhost`
na loopback), portál na `http://portal.proto.localhost:3000`.

## Nasazení

Bez registry. `deploy/` obsahuje manifesty (Namespace, ConfigMap, šablonu Secretu bez hodnot,
Deployment, Service, HTTPRoute na Gateway `web` s hostname `*.<doména>`, ServiceAccount bez tokenu
kvůli NFR-02) a runbook: sestavit image, `docker save`, importovat na workery přes
`ctr -n k8s.io images import`, `imagePullPolicy: Never` (D01a) a tag podle commitu. Dál runbook
popisuje, co musí existovat mimo cluster: databáze a uživatel v Postgresu, bucket a klíč v Garage,
klient v Keycloaku, Gmail heslo aplikace, Slack webhook. Na infru nesaháme, Jan runbook spustí sám.

## Proces vývoje

Řídí hlavní agent. Agenti jsou definovaní v `.claude/agents/`: `be-dev`, `fe-dev`, `reviewer`, `qe`.

Pro každý ticket:

1. **Testy.** Instance `be-dev` / `fe-dev` v režimu TESTY napíše testy podle ticketu a zadání. Testy
   musí padat ze správného důvodu (chybí implementace), ne kvůli chybě v testu.
   BE: integrační testy přes celá flow (HTTP -> Nest -> skutečný Postgres a Garage z docker compose).
   FE: komponentové testy (Vitest + RTL + MSW podle `api.md`). Žádné E2E testy přes celý stack.
2. **Implementace.** Nová instance téhož agenta v režimu IMPLEMENTACE. Testy nemění; když je test
   chybný, opraví ho a důvod zapíše do `decisions-log.md`.
3. **Review.** Agent `reviewer` projde diff, spustí testy, typecheck a lint, rozjede aplikaci lokálně
   a proklikne akceptační kritéria ticketu. Verdikt `SCHVALENO` nebo `VRACENO` se seznamem nálezů.
   Nejvýš 3 vrácení, potom se ticket pustí a nevyřešené připomínky se zapíšou do ticketu.
4. **Commit** hlavní agent, jeden na ticket, na `feat/portal`.

BE a FE tickety běží souběžně (oddělené složky). BE tickety mezi sebou sekvenčně, sdílejí moduly.
Po posledním ticketu `qe` projde všechna AK-01 až AK-30 na lokálním stacku v Chrome i Firefoxu,
nálezy se vrací jako opravné tickety. Nakonec protokol ověření (P01).

Každý dispatch subagenta a jeho výsledek zapisuje hlavní agent do `docs/ai-log.md`: prompt, co se
vrátilo, co jsme ověřovali, opravovali nebo odmítli. Je to podklad pro protokol.

## Tickety a pořadí

| Ticket | Název | Závisí na |
|---|---|---|
| B01 | BE základ, datový model, lokální stack, testovací harness | - |
| F01 | FE základ, vizuální styl, přihlášení na straně FE | - |
| B02 | Přihlášení OIDC a ochrana portálu | B01 |
| F02 | Seznam prototypů | F01 |
| B03 | Kontrola archivu a subdomény (SVC-01) | B01 |
| F03 | Formuláře nahrání a průběh nasazení | F01 |
| B04 | Úložiště a obsluha prototypů (FR-09) | B01 |
| F04 | Detail prototypu: verze, návrat, smazání, historie | F01 |
| B05 | Čtecí API: seznam, detail, historie | B02 |
| F05 | Historie nasazení | F01 |
| B06 | Notifikace: e-mail a Slack (SVC-07, SVC-09) | B01 |
| B07 | Nasazení nového prototypu a nové verze | B02-B06 |
| B08 | Návrat na verzi (SVC-03) | B07 |
| B09 | Smazání prototypu (SVC-04) | B07 |
| D01 | Image, docker compose s aplikací, manifesty a runbook | B09, F05 |
| Q01 | QE: proklik AK-01 až AK-30 | D01 |
| P01 | Protokol ověření (PDF, max 2 strany) | Q01 |
