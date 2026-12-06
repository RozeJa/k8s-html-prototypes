# F03 Formuláře nahrání a průběh nasazení

**Zadání:** UC-01, UC-02, FR-03, FR-04, FR-07, AK-03 (formulář), AK-11 (formulář), AK-30, T5 kap. 7
**Závisí na:** F01

## Rozsah

- `/prototypy/novy`: pole subdomény s pevnou příponou `.<domain>` z `/api/config`, výběr `.zip`
  (přetažení i dialog), popis s počítadlem a tvrdým limitem 500 znaků, odeslat.
- `/prototypy/:id/nova-verze`: subdoména jen zobrazená, žádné pole subdomény (AK-11).
- Při `demoFaults` navíc volba „Simulace chyby“ (žádná, nedostupnost, chyba zápisu), vizuálně
  oddělená jako ladicí.
- Odeslání přes `XMLHttpRequest` kvůli průběhu nahrávání, s hlavičkou `X-Portal-Request`.
- `422`: seznam chyb podle `docs/design.md`, subdoména a popis zůstanou, výběr souboru se vyprázdní
  (FR-07). `503` a `400`: hláška z odpovědi.
- Komponenta „Průběh a výsledek nasazení“, kterou použije i F04: „Probíhá nasazení“, průběh a čas,
  po dokončení výsledek („Nasazeno“ / „Nasazeno, verze N“ / chyba), odkaz, log kroků, varování.

## Akceptační kritéria ticketu

1. Popis o 501 znacích nejde zadat (AK-30).
2. Po `422` zůstane subdoména a popis, zobrazí se všechny chyby s kódem a souborem.
3. Formulář nové verze nemá pole subdomény.
4. Výsledek `NEUSPECH` ukáže chybu a kroky, `USPECH` odkaz na prototyp.
5. Simulace se ukáže jen při `demoFaults: true` a odešle se jako `simulate`.

## Testy (píšou se první)

Komponentové s MSW (XHR přes MSW funguje).

## Review

- Kolo 1: SCHVALENO (38 mutací, 6 skutečných mezer v testech). Nález pro B07: `\r\n` v multipartu
  (zapsáno do api.md a B07). Ostatní doporučení přesunuta do F04, která komponentu znovu používá.
