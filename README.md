# Portál prototypů

Školní prototyp pro OMO, úkol 6. Zadání a plán jsou v `docs/`.

## Lokální spuštění

Potřeba: Node 24, Docker s Compose.

```sh
docker compose up -d --wait   # Postgres, Garage, Keycloak, Mailpit
cp .env.example .env
npm install                   # vygeneruje i Prisma klienta
npm run db:migrate
npm run dev                   # http://portal.proto.localhost:3000
```

`docker compose up -d --wait` skončí kódem 0, až jsou všechny služby zdravé a doběhla inicializace
Garage (layout, klíč s právem zakládat buckety, bucket) i lokální nastavení Keycloaku (tajemství klienta, redirect, testovací
účty). Když inicializace selže, skončí chybou. Lze ho tedy řetězit, např.
`docker compose up -d --wait && npm run test:int`. Inicializace běží jako jednorázové kontejnery
`garage-init` a `keycloak-init` (v `docker compose ps -a` stav `Exited (0)`) při každém `up` znovu
a je idempotentní. Čekání na ně zajišťuje pomocná služba `init-done`.

### Aplikace v kontejneru (profil `app`)

```sh
docker compose --profile app up -d --build --wait   # http://portal.proto.localhost:3000
docker compose --profile app stop app app-net
```

Spustí produkční image (`Dockerfile`) proti službám výše, místo `npm run dev` (oba chtějí port 3000).
Proměnné bere z `.env.example`, adresy služeb v compose síti a cesty v image přepisuje `environment`
služby `app`. Vlastní hodnoty (např. `RESERVED_SUBDOMAINS` pro AK-23) jdou do `.env.app`, který
není v gitu, a projeví se po `docker compose --profile app up -d app`. `NODE_ENV` tu není
`production`, protože aplikace běží po HTTP a s `production` by nastavovala `__Host-` cookie
a `https` redirect. Kontejner `app-net` drží síť aplikace a přeposílá její `localhost:8080`
na Keycloak, takže issuer `http://localhost:8080/...` platí pro prohlížeč i aplikaci.
Nasazení do clusteru popisuje `deploy/RUNBOOK.md`.

### Služby a porty (jen na 127.0.0.1)

| Služba      | Port                   | Poznámka                                                    |
| ----------- | ---------------------- | ----------------------------------------------------------- |
| Postgres 18 | 5433                   | uživatel i heslo `prototypy`, databáze `prototypy`          |
| Garage (S3) | 3900                   | region `garage`, bucket `prototypes`, klíč v `.env.example` |
| Keycloak    | 8080                   | realm `prototypy`, administrace `admin` / `admin`           |
| Mailpit     | 1025 (SMTP), 8025 (UI) | http://localhost:8025                                       |

Aplikace běží na portu 3000.

### Testovací účty (jen lokálně)

| Login      | Heslo   | E-mail               |
| ---------- | ------- | -------------------- |
| `jnovak`   | `heslo` | jnovak@example.com   |
| `pdvorak`  | `heslo` | pdvorak@example.com  |
| `mspravce` | `heslo` | mspravce@example.com |

Realm `deploy/keycloak/realm-prototypy.json` neobsahuje žádné účty, tajemství ani lokální adresy
a jde i do produkce. Lokální doplňky přidává `docker/keycloak/init.mjs`.

## Skripty

| Skript                              | Co dělá                                                       |
| ----------------------------------- | ------------------------------------------------------------- |
| `npm run dev`                       | backend v režimu watch, proměnné z `.env`                     |
| `npm run build`                     | sestavení všech workspaces                                    |
| `npm test`                          | unit a komponentové testy                                     |
| `npm run test:int`                  | integrační testy BE proti Postgresu a Garage z docker compose |
| `npm run typecheck`, `npm run lint` | kontrola typů a lint                                          |
| `npm run db:migrate`                | aplikuje migrace na `DATABASE_URL`                            |

Každý běh integračních testů si založí vlastní databázi `prototypy_test_<běh>` (s migracemi)
a bucket `prototypes-test-<běh>`, mezi testy je vyprázdní a na konci smaže (viz
`backend/test/harness/env.ts` a `run.ts`). Souběžné běhy si tak data nepřepisují. Zbytky přerušených
běhů starší než 6 hodin smaže další běh. Před spuštěním musí běžet docker compose.
