# B07 Nasazení nového prototypu a nové verze

**Zadání:** UC-01, UC-02, FR-03, FR-04, FR-07, FR-08, FR-13 až FR-16, FR-18, SVC-02, SVC-05,
SVC-06, SVC-08, NFR-03, NFR-04; AK-02 až AK-13, AK-17, AK-27 až AK-30
**Závisí na:** B02, B03, B04, B05, B06

## Cíl

Jádro procesu: brána „Kontroly prošly?“, uložení verze, test dostupnosti, brána „Prototyp dostupný?“
a obě koncové větve.

## Rozsah

- `POST /api/prototypes` a `POST /api/prototypes/:id/versions` podle `docs/api.md`. Multer na disk do
  `TMP_DIR`, limit `MAX_ARCHIVE_BYTES + 1` -> chyba K2 v `422`. Popis nad 500 znaků `400`, délka se počítá až po převodu
  `\r\n` na `\n` (prohlížeč tak posílá konce řádků v multipartu; test s víceřádkovým popisem o 500 znacích). Dočasný
  soubor se smaže vždy.
- Kontrola (B03). Neprošla -> `422`, nic se neuloží, do historie nic (FR-16).
- SVC-02: u nového prototypu založení `AKTIVNI` (souběh na stejnou subdoménu skončí chybou S3
  díky unikátnímu indexu), zvýšení `lastVersionNumber` (nikdy se nesnižuje), zápis souborů proudem
  z archivu do `<id>/v<n>/`, kontrola skutečně rozbalených bajtů proti limitu, záznam `Version`,
  zapamatování předchozí aktuální verze, nastavení nové jako aktuální.
- SVC-05: `GET https://<sub>.<doména>/`, případně přes `AVAILABILITY_CHECK_BASE_URL` s hlavičkou Host.
  Projde při 200 a těle shodném s `index.html` nové verze. Timeout z konfigurace.
- Selhání zápisu = neúspěšný test bez volání SVC-05 (T5 SVC-02).
- SVC-06 podle tabulky akcí, maže jen zapsané klíče; selhání obnovení se zaloguje a připíše k chybě.
  Pak historie `NEUSPECH` a SVC-07 e-mail autorovi (e-mail ze session).
- Úspěch: SVC-08 historie `USPECH` (selhání = varování v odpovědi, notifikace i tak), SVC-09 Slack.
- `DeployResult.steps` s názvy úloh BPMN v pořadí, jak proběhly.
- `simulate`: `NEDOSTUPNOST` (obsluha subdomény vrací 500 po dobu požadavku), `CHYBA_ZAPISU`
  (adaptér úložiště selže). Jen při `DEMO_FAULTS=true`, jinak `400`.

## Akceptační kritéria ticketu

AK-02, 03 až 10 a 29 přes HTTP (nic v DB, v úložišti ani v historii), 11, 12 (další verze dostane
číslo 4, do Slacku nic), 13 (subdoménu lze hned znovu použít), 17, 27, 28, 30 (`400` na API).

## Testy (píšou se první)

Integrační přes HTTP s přihlášeným uživatelem, skutečným testem dostupnosti proti testovací instanci
aplikace, Mailpitem a stubem Slacku. U každého neúspěchu ověřit stav DB, bucketu, historie, e-mailu
a Slacku.

## Pasti a poznámky

- 1 GB archiv se nesmí načíst do paměti ani rozbalit na disk.
- Selhání SVC-06 nesmí skončit 500 bez záznamu: zalogovat, zapsat do historie, poslat e-mail.

## Doplněno z review B05

`GET /api/history/subdomains` načítá celou tabulku historie (Prisma dělá `distinct` v paměti).
Přepsat na `groupBy({ by: ['subdomain'] })`, chování beze změny.

## Doplněno z oprav B03 a B04

- Archiv rozbalovat jen přes `ZipArchive.readEntries` (koncový záznam s menším počtem položek se čte
  jen do uvedeného počtu, jiné čtení adresáře by obešlo kontrolu). yauzl neověřuje CRC32.
- `FileToWrite.size` předávat z položky archivu, musí sedět; chyba proudu = selhání uložení.
- `emptyTestBucket` v `harness/s3.ts` maže dávkou: klíč se zakázaným znakem by rozbil další testy.
- `history.controller.ts`: zpětná kontrola data přes `Date.UTC` čte roky 0-99 jako 1900-1999
  (`from=0020-...` dá 400). Použít `setUTCFullYear` (review F05).

## Převzato z review B03 kolo 3

Ticket B03 byl puštěn po třetím vrácení. B07 opraví (každé testem; kód v `backend/src/checks`):
1. [BLOKUJICI] Odpověď 422 vrací nejvýš prvních 100 chyb a na konci souhrnnou chybu
   „… a dalších N chyb.“ (rule toho druhu, který převažuje, `file: null`). Kontrola sama počet chyb
   omezí už při sběru, aby nedržela desítky tisíc objektů. Zapsat do decisions-log (FR-07 chce
   všechny chyby najednou, omezení je kvůli NFR-04).
2. `getFileNameLowLevel` dostane jen první extra pole 0x7075.
3. Mez délky klíče snížit na 400 B (Garage s LMDB, ověřit v runbooku D01 `db_engine` na homelabu).
4. Testy hranice rozpočtu adresáře (END_RECORD_BYTES, ZIP64_END_BYTES, `>` vs `>=`), hranice
   zkrácení a nerozdělení páru surogátů ve zkrácené cestě.
5. Runtime kontrola `typeof readEntryCursor === 'number'`, jinak výjimka.
6. Hláška K2 u rozpočtu adresáře ať zmíní i komentáře a extra pole, ne jen délku jmen.
Měření a reprodukce: /tmp/claude-1000/s/420581891915/scratchpad/review-b03-r3/ (big/ctrl-20k.zip,
big/plain-20k.zip, big/crc-max.zip, scripts/measure2.js, gen-crc.js).

## Review

- Kolo 1: VRACENO (422 s limitem bez změny kontraktu a s chybným počtem v UI, souběh nahrání bez zámku).
- Kolo 2: SCHVALENO. Doporučení do B08a: test dvojí chyby u nového prototypu (`newServed`),
  věta v .env.example, že `UPLOAD_REQUEST_TIMEOUT_MS` pod 60 s neplatí (Node prohodí s headersTimeout);
  FE: oddělovač tisíců v nadpisu počtu chyb.
