# B08 Návrat na verzi (SVC-03)

**Zadání:** UC-03, FR-11, FR-13 až FR-16, FR-18, NFR-06, SVC-03, SVC-05 až SVC-09; AK-14, AK-22
**Závisí na:** B07

## Rozsah

`POST /api/prototypes/:id/current-version`. Změna ukazatele bez kopírování souborů, test dostupnosti,
obnova původní aktuální verze při neúspěchu, historie `NAVRAT_VERZE`, e-mail při neúspěchu, Slack
při úspěchu s odkazem, číslem a popisem vybrané verze a autorem. Verze už aktuální `409`,
neexistující `404`. `simulate`: `NEDOSTUPNOST`, `CHYBA_ZAPISU` (selhání změny ukazatele).

## Akceptační kritéria ticketu

AK-14 (API část), AK-22, `409` a `404`, žádná verze nevznikne ani nezanikne, soubory všech verzí
v úložišti zůstanou.

## Testy (píšou se první)

Integrační přes HTTP, nastavení tří verzí přes endpointy z B07.

## Doplněno z F04

`409` a `404` vrací tělo `{ "message": "..." }` česky (Q-F04-1), FE ho zobrazí.

## Doplněno z review B05

Po návratu na v1 ověřit i `GET /api/prototypes/:id`: `current` jen u v1 (mutace výběru aktuální
verze v B05 testy přežila).

## Review

- Kolo 1: SCHVALENO. Doporučení řeší doladění B08a (spolu s B09a, stejné soubory, po opravě B07):
  1. Zámek: horní mez čekajících změn na pod (-> 503), `lock_timeout`, keepalive a
     `connectionTimeoutMillis` na zamykacím spojení, `client.end()` bez blokování odpovědi
     (24 čekajících změn vyčerpalo spojení Postgresu a shodilo i čtení a obsluhu).
  2. Šetrné ukončení na SIGTERM (`enableShutdownHooks`, dokončit rozběhnuté změny), jinak rolling
     update nechá změnu napůl bez záznamu v historii (ověřeno reviewerem).
  3. Požadavek, jehož klient odešel při čekání na zámek, se nemá provést.
  4. Když selže i obnovení, odpověď ať hlásí skutečný stav ukazatele (jako oprava B07).
  5. `findVersion` s chybou DB -> 503, ne 500.
  6. Testy: 503 ze zámku, nečitelný index.html vybrané verze, změny různých prototypů na sebe nečekají.
  7. api.md: 400 a 503 u `current-version`; `1e300` v hlášce.
- Doladění B08a/B09a hotovo (771/771), bez dalšího kola review, ověřuje ho QE.
