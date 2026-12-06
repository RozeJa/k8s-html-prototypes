# F02 Seznam prototypů

**Zadání:** FR-02, AK-20, T5 kap. 7
**Závisí na:** F01

## Rozsah

Tabulka: subdoména jako odkaz na `url` (mono, `↗`, nový panel), aktuální verze (`v2`), kdo nahrál,
kdy. Klik na řádek otevře detail. Tlačítko „Nový prototyp“. Prázdný stav jednou větou. Načítání
a chyba API.

## Akceptační kritéria ticketu

AK-20 nad daty z MSW (smazaný prototyp API nevrací, FE nic nefiltruje), prázdný stav, navigace.

## Testy (píšou se první)

Komponentové s MSW.

## Review

- Kolo 1: SCHVALENO. Doporučení přesunutá do F04 (stejný vzor tabulky): označení textu v řádku otevře
  detail; při chybě opakovaného načtení se ukáže hláška i stará tabulka bez mezery; 63znaková subdoména
  s dlouhým loginem přeteče při 1024 px; řádek bez role pro čtečky.
