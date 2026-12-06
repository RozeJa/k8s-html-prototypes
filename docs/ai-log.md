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
