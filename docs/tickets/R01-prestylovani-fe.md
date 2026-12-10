# R01 Přestylování FE

**Zadání:** NFR-08 (Chrome a Firefox, desktop), `docs/design.md`
**Závisí na:** F01 až F05, Q01a

## Cíl

FE nemá vypadat jako generická AI aplikace a má využít šířku velkého monitoru (2K a víc).
Původní paleta (krémové pozadí `#F3F0E8` s oranžovou `#E2531B`) působila jako Claude a obsah
stál v pevném sloupci 1120px vlevo.

## Rozsah

- **Paleta** podle nové tabulky v `docs/design.md`: chladná šedá `paper`, bílý `surface`, `ink`
  `#101418`, signální žlutá `#FFD21F` jen jako výplň a pruh (štítek AKTUÁLNÍ, pruh aktuální verze,
  aktivní položka lišty, hover primárního tlačítka). Fokus je obrys `ink`, průběh linka 4px `ink`.
- **Layout:** tmavá postranní lišta (`<header>`, role `banner`) od 900px po celé výšce: značka
  a doména, navigace „Prototypy“ a „Historie nasazení“, dole login a „Odhlásit“. Pod 900px táž lišta
  nahoře v řádku.
- **Šířka:** obsah plynule do 110rem, okraje rostou s oknem. Velikosti písma v rem, kořen 106,25 %,
  od 1920px 112,5 %, od 2400px 118,75 %.
- **Písmo:** Archivo (UI) a JetBrains Mono (data) přes `@fontsource`, IBM Plex odebrané.
- **Prvky:** ostré rohy, hlavička tabulky na `paper` s linkou `ink`, popisky v mono, nadpis stránky
  30px s linkou 2px, akce stránky (`PageTitle.action`) vpravo na řádku nadpisu.

## Mimo rozsah

- Texty, chování, API a testy chování se nemění. Mění se jen vzhled a testy, které hlídají vzhled.
- Úzká okna pod 1024px: tabulka verzí smí přetéct do vodorovného posuvníku.

## Akceptační kritéria ticketu

1. Na 2560×1440 obsah využije šířku (žádný pevný sloupec 1120px), písmo je větší než na 1280px.
2. Na 1280×800 a 1024×768 se nic nerozbije: lišta, nadpis s akcemi vpravo, tabulky, formulář.
3. Žádná krémová ani oranžová, žádné zaoblení, stíny ani gradienty. Žlutá nikde jako text na světlé ploše.
4. Fokus z klávesnice je vidět na všech ovládacích prvcích, i v tmavé liště.
5. Testy FE, typecheck, lint a build projdou. Testy vzhledu odpovídají novým hodnotám v `docs/design.md`.
6. AK z F01 až F05 dál platí (navigace, aktuální verze, dialog smazání, průběh nasazení, chyby kontroly).

## Testy (píšou se první)

Výjimka: změna je čistě vizuální a vznikla iterativně podle snímků se zadavatelem, testy vzhledu
(`theme.test.tsx` a barvy či písmo v testech stránek) se přepsaly na nové hodnoty spolu s implementací.

## Pasti a poznámky

- `<header>` uvnitř `<aside>` by roli `banner` ztratil, testy layoutu ji hledají.
- UA styl tlačítek resetuje `word-spacing`, proto ho `MuiButton` nastavuje znovu.
- `typography.fontSize` v tématu MUI musí zůstat číslo.

## Review
<!-- doplňuje hlavní agent: kolo, verdikt, nevyřešené připomínky -->
- 2026-12-10: vzhled schválil Jan nad snímky a v lokálně běžící aplikaci (`--profile app`).
  Review agenta `reviewer` běželo při commitu, jeho nálezy se řeší v navazujícím ticketu.
- Kolo 1 (reviewer): VRACENO. Blokující nález 1 (na 1024px přetékají tabulky detailu a historie
  kvůli liště od 900px) a doporučení 2 až 8. Vše řeší R01a.
