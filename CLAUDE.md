# Portál prototypů (k8s-html-prototypes)

Školní prototyp pro OMO, úkol 6: aplikace podle analytického zadání z úkolu 5.

## Zdroje pravdy

- `docs/zadani/T5-analyticke-zadani.md` - požadavky (FR, NFR, UC, SVC, AK). Platí přednostně.
- `docs/zadani/T4-to-be-pruvodni-zprava.md`, `T4-to-be.bpmn`, `T4-triaz.dmn` - proces TO-BE.
- `docs/plan.md` - architektura, proces vývoje, nasazení.
- `docs/api.md` - kontrakt API mezi BE a FE. Změna kontraktu jen přes zápis do `docs/decisions-log.md`.
- `docs/design.md` - vizuální styl FE.
- `docs/tickets/` - jeden soubor na ticket.

## Stack

- `backend/` - NestJS + TypeScript, Prisma nad PostgreSQL, S3 (Garage, path-style, region `garage`), Jest + supertest.
- `frontend/` - React + TypeScript, Vite, MUI s vlastním tématem, TanStack Query, Vitest + React Testing Library + MSW.
- Jeden image: backend servíruje API, sestavený frontend i obsah prototypů podle hlavičky Host.
- Lokálně jen Docker (`docker compose`): Postgres, Garage, Keycloak, Mailpit. Žádný lokální Kubernetes.
- `deploy/` - manifesty pro Kubernetes a runbook. Na infrastrukturu se nesahá, jen se připravují soubory.

## Pravidla

1. Nikdy znak em dash. Místo něj `-`.
2. UI česky. Identifikátory v kódu anglicky, hodnoty výčtů přesně podle zadání (`NOVY_PROTOTYP`, `USPECH`...), názvy kroků v odpovědi nasazení přesně podle úloh BPMN.
3. KISS, DRY. Komentáře krátké, jen *proč*, nikdy *co*.
4. Co subagent rozhodl sám bez podkladů, zapíše do `docs/decisions-log.md`. Otevřené otázky s předpokladem a odůvodněním do `docs/open-questions.md`. Oba soubory jen doplňovat, nikdy přepisovat.
5. Subagenti necommitují. Commit dělá hlavní agent, jeden na ticket, na větvi `feat/portal`. Nikdy push.
6. Tajemství nikdy do repa. `.env` je v `.gitignore`, v repu jen `.env.example`.
