# F04 Detail prototypu: verze, návrat, smazání, historie

**Zadání:** UC-02 až UC-04, FR-10, FR-11, FR-12, AK-14 (UI), AK-15 (UI), AK-16, AK-21, T5 kap. 7
**Závisí na:** F01, F03 (komponenta výsledku)

## Rozsah

- Hlavička: subdoména jako odkaz, kdo a kdy založil, akce „Nahrát novou verzi“ a „Smazat prototyp“.
- Tabulka verzí (číslo, kdo, kdy, popis, velikost a počet souborů), aktuální označená podle
  `docs/design.md`, u ostatních „Nastavit jako aktuální“. U aktuální se volba nenabízí (UC-03 3a).
- Návrat: zavolá API, ukáže průběh a výsledek („Aktuální je verze N“), obnoví data.
- Smazání: dialog s textem z UC-04 krok 2, „Zrušit“ nic nezmění (AK-16), úspěch přejde na seznam
  s potvrzením, neúspěch ukáže chybu a zůstane.
- Při `demoFaults` volba simulace i u návratu a smazání.
- Pod verzemi historie prototypu.

## Akceptační kritéria ticketu

AK-21 nad MSW, AK-16, volba návratu chybí u aktuální verze, po smazání navigace na seznam.

## Testy (píšou se první)

Komponentové s MSW.
