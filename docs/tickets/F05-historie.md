# F05 Historie nasazení

**Zadání:** FR-17, NFR-05, AK-18, AK-15 (bez úprav), T5 kap. 7
**Závisí na:** F01

## Rozsah

Filtr subdomény (z `/api/history/subdomains`, včetně smazaných, volba „všechny“) a období (rychlá
volba měsíce a od-do, výchozí aktuální měsíc, hranice v místním čase převedené na ISO). Souhrn
„4 změny, 1 neúspěšná“ se správnými tvary. Tabulka: čas, uživatel, subdoména, akce (česky), verze,
výsledek, chyba. Žádné ovládání úprav ani mazání.

## Akceptační kritéria ticketu

AK-18 nad MSW (správné parametry dotazu a zobrazený souhrn), žádné tlačítko úpravy nebo smazání.

## Testy (píšou se první)

Komponentové s MSW.
