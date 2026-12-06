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

## Doplněno z review B05

`from` a `to` s posunem `+01:00` kódovat přes `URLSearchParams`, nekódované `+` přijde jako mezera (400).

## Doplněno z review F04

Opravit v souborech F04 spolu s F05:
1. Po potvrzení smazání a po „Nastavit jako aktuální“ fokus spadne na `body` a výsledek se čtečce
   neohlásí. Přesunout fokus na oblast výsledku (`tabIndex=-1`) nebo ji udělat `role="status"`.
2. Hláška „Prototyp X byl smazán.“ je ve stavu historie prohlížeče, po Zpět (a v Chromiu po F5) se
   ukáže znovu. Po zobrazení stav smazat (`navigate('.', { replace: true, state: null })`).
3. Po chybě 409, 404 nebo 500 u návratu a smazání znovu načíst detail (`invalidateQueries` i v `onError`).
4. Testy pro přeživší mutace: `key={submittedAt}` (čas druhé akce od nuly), autofocus „Zrušit“,
   volba simulace návratu neaktivní během požadavku, barva výsledku v historii, úvodní věta
   „Návrat na verzi N se nezdařil.“, odfiltrování smazaného prototypu z cache seznamu, `removeQueries` detailu.

## Review

- Kolo 1: SCHVALENO. AK-18 ověřeno i proti skutečnému backendu B05. Doporučení (test `useState`
  hlášky nehlídá, fokus po úspěšném smazání na `body`, problikávání chyby při psaní roku v Chromiu)
  řeší doladění F05a.
