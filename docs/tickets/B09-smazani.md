# B09 Smazání prototypu (SVC-04)

**Zadání:** UC-04, FR-12, FR-16, FR-18, NFR-05, SVC-04; AK-15, AK-26
**Závisí na:** B07

## Rozsah

`DELETE /api/prototypes/:id`. Nejdřív smazat prefix `<id>/` v úložišti, pak `SMAZANY` a `deletedAt`.
Selhání úložiště: prototyp zůstane `AKTIVNI`, historie `SMAZANI` `NEUSPECH`, chyba v odpovědi,
žádný Slack ani e-mail. Úspěch: historie `SMAZANI` `USPECH` bez čísla verze, Slack se subdoménou
a autorem. Verze a historie v DB zůstanou. `simulate`: `CHYBA_MAZANI`.

## Akceptační kritéria ticketu

AK-15 (API část: 404 na subdoméně, prázdný prefix, historie zůstala, `demo-klient` lze znovu založit),
AK-26 včetně úspěšného opakování.

## Testy (píšou se první)

Integrační přes HTTP.

## Doplněno z F04

`DELETE` bez simulace musí přijmout tělo `{}` i žádné tělo (Q-F04-2).

## Review

- Kolo 1: SCHVALENO. Doporučení řeší doladění B09a (po opravě B07 a review B08, stejné soubory):
  1. Test větve „soubory smazané, zápis stavu do DB selhal“ (mutace spolknutí chyby přežila).
  2. Test částečného selhání `deletePrefix` (druhá dávka).
  3. `DELETE` s tělem jiného Content-Type než JSON se tiše ignoruje a smaže naostro: odmítnout 415/400
     (týká se i `current-version`).
  4. Nevalidní JSON vrací anglický text Nestu a pole mimo kontrakt: jednotná česká `400 {message}`.
  5. Hláška 503 u smazání a návratu nemá být „Kontrolu nelze dokončit…“.
  6. Testy pro přeživší mutace (prohozený detail kroku, varování při nezapsané historii).
- Doladění B08a/B09a hotovo (771/771), bez dalšího kola review, ověřuje ho QE.
