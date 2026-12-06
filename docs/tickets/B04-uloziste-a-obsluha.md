# B04 Úložiště a obsluha prototypů

**Zadání:** FR-09, NFR-03, T5 kap. 6 „Obsluha prototypů“, AK-19, AK-28
**Závisí na:** B01

## Cíl

Adaptér S3 a obsluha požadavků na `<sub>.<doména>`, na které závisí test dostupnosti.

## Rozsah

- `StorageService`: zápis proudem s `Content-Type` podle přípony (`mime-types`), vrací seznam
  zapsaných klíčů (SVC-06 maže jen ty), čtení proudem, smazání prefixu se stránkováním.
  Zapisovat a mazat smí jen pod `<id>/v<n>/` resp. `<id>/`, jinak výjimka (NFR-03).
- Middleware podle Host (bez portu, malá písmena): `PORTAL_HOST` -> portál; přesně jeden label před
  `.<PROTOTYPE_DOMAIN>` -> prototyp; jinak 404.
- Cesta: dekódovat, `/` -> `index.html`, končí `/` -> `index.html` složky, segment `..` -> 404.
  Aktivní prototyp s aktuální verzí, objekt `<id>/v<n>/<cesta>`, jinak 404.
- Odpověď: `Content-Type`, `Content-Length`, `Cache-Control: no-cache`, `X-Content-Type-Options: nosniff`.
  Jen `GET` a `HEAD`, jinak 405. Bez přihlášení.
- Simulace chyb pro B07 až B09: `FaultService`, kterým lze po dobu požadavku nastavit, že obsluha dané
  subdomény vrací 500 a že zápis nebo mazání v úložišti pro daný prototyp selže.

## Mimo rozsah

Endpointy nahrání a nasazení.

## Akceptační kritéria ticketu

1. AK-19: `styles.css` bez přihlášení, `/docs/` vrátí `docs/index.html`, `/neexistuje.css` 404,
   `a.demo-klient.<doména>` 404.
2. AK-28 (čtecí část): `/app.js` a `/data.json` vrací obsah beze změny s typem podle přípony.
3. Smazaný prototyp a neznámá subdoména 404, portálový host se jako prototyp neobsluhuje.
4. Zápis mimo `<id>/v<n>/` adaptér odmítne.
5. Registrovaná nedostupnost vrací 500 jen pro danou subdoménu a jen do odregistrování.

## Testy (píšou se první)

Integrační: data založená přímo v DB a v testovacím bucketu, požadavky s hlavičkou Host.

## Review

- Kolo 1: VRACENO (socket SDK obsazený navždy po přerušeném požadavku, chybějící timeouty S3,
  pozdní chyba proudu, writtenKeys, znaky mimo XML 1.0).
- Kolo 2: SCHVALENO s doporučeními, řeší doladění B04a: obsluha při klientovi, který nečte,
  `maxAttempts: 1` u čtecího klienta, testy HEAD a odchodu uprostřed těla. Přijaté riziko: pomalé
  čtení (200 spojení) vyřadí obsluhu i nasazení; plná ochrana je limit spojení na Gateway (D01 runbook).
