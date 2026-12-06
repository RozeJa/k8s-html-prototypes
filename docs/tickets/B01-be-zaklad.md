# B01 BE základ, datový model, lokální stack, testovací harness

**Zadání:** T5 kap. 5 (entity, konfigurace), NFR-05, NFR-07
**Závisí na:** -

## Cíl

Kostra, na které stojí všechny další BE tickety: běžící NestJS, schéma databáze, lokální služby
v dockeru a harness pro integrační testy.

## Rozsah

- Kořen repa: npm workspaces (`backend`, `frontend`), `.gitignore`, `.editorconfig`, Prettier, ESLint,
  `.env.example` se všemi proměnnými z `docs/plan.md` a výchozími hodnotami z T5 kap. 5
  (rezervovaná jména `www portal api admin mail`, seznam přípon, 1 GB).
- `backend/`: NestJS, modul konfigurace s validací při startu (chybějící povinná proměnná = srozumitelná
  chyba a pád), seznamy oddělené mezerou. `GET /healthz` odpovídá na jakýkoli Host (sondy Kubernetes).
- Prisma schéma podle T5 kap. 5: `Prototype` (stav `AKTIVNI`/`SMAZANY`, `currentVersionId`,
  `lastVersionNumber` výchozí 0, `createdBy`, `createdAt`, `deletedAt`), `Version` (unikátní
  `(prototypeId, number)`, `storagePath`, `description` do 500, `sizeBytes`, `fileCount`,
  `uploadedBy`, `uploadedAt`), `HistoryEntry` (kopie `subdomain`, `action`, `versionNumber`,
  `outcome`, `error`). Hodnoty výčtů přesně podle zadání.
- Migrace v SQL navíc: částečný unikátní index na `subdomain` jen pro `AKTIVNI` (S3, opětovné použití
  po smazání) a trigger, který zakáže `UPDATE` a `DELETE` nad historií (NFR-05).
- `docker-compose.yml`: `postgres:18.7`, `dxflrs/garage:v2.6.0` (single node, idempotentní init:
  layout, import pevného vývojového klíče, buckety `prototypes` a `prototypes-test`), Keycloak
  (připnutá aktuální verze) s realmem `prototypy`. Konfigurace realmu a důvěrného klienta `portal`
  bez jediného účtu je v `deploy/keycloak/realm-prototypy.json` (jde i do produkce), lokální
  testovací účty (`jnovak`, `pdvorak` s e-maily a další podle potřeby) se přidají zvlášť jen
  v docker compose. Redirect `http://portal.proto.localhost:3000/auth/callback`,
  a Mailpit (SMTP 1025, UI 8025).
- Harness integračních testů (`backend/test/**/*.int-spec.ts`): migrace testovací DB, vyčištění DB
  a testovacího bucketu mezi testy, `createTestApp()` naslouchající na náhodném portu (test
  dostupnosti potřebuje skutečný HTTP server), pomocník na sestavení `.zip` v testu.
- Skripty: `dev`, `build`, `test`, `test:int`, `typecheck`, `lint`, `db:migrate`.
- `README.md`: lokální spuštění.

## Mimo rozsah

Přihlášení (B02), endpointy API, obsluha prototypů.

## Akceptační kritéria ticketu

1. `docker compose up -d` na čistém stroji doběhne a všechny služby jsou zdravé, druhé spuštění initu
   Garage nic nerozbije.
2. `npm run test:int` projde: `/healthz`, zápis a čtení objektu v Garage, zápis do DB.
3. Bez `DATABASE_URL` aplikace nenastartuje a řekne proč.
4. `UPDATE` i `DELETE` řádku historie skončí chybou databáze.
5. Dva aktivní prototypy se stejnou subdoménou DB nepustí, aktivní a smazaný ano.

## Testy (píšou se první)

Integrační testy bodů 2 až 5. Konfigurace: test výchozích hodnot a rozdělení seznamů.

## Pasti a poznámky

- Keycloak issuer musí být stejný pro prohlížeč i aplikaci. Aplikace lokálně běží na hostu, takže
  `http://localhost:8080/realms/prototypy` stačí. Kontejnerizovanou aplikaci řeší D01.
- `sizeBytes` jako `BigInt` v Prisma, do JSON jako číslo.
- TRUNCATE trigger nezablokuje, testy ho smí použít pro úklid.

- Kolo 1: VRACENO. Blokující: `docker compose up -d --wait` vždy kód 1 a nečeká na keycloak-init.
- Kolo 2: SCHVALENO. Nevyřešené doporučení: trigger aktuální verze nehlídá změnu
  `Version.prototypeId` (aplikace verze mezi prototypy nepřesouvá).
