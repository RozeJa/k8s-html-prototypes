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
