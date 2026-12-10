# Vizuální styl FE

Portál je evidence verzí a deník nasazení. Má působit jako přesný pracovní nástroj, ne jako
SaaS dashboard ani generická AI aplikace. Hustá, čitelná data, papír a inkoust, jedna signální barva.

## Zakázáno

Krémové pozadí s oranžovou (vypadá jako Claude), gradienty, glassmorphism, emoji, fialová a indigo, velké zaoblené karty se stíny, hero sekce,
uvítací texty („Vítejte zpět“), centrovaný marketingový layout, font Inter, ikony jisker,
ilustrace v prázdných stavech, výchozí vzhled MUI (modrá primární, elevation, zaoblení 4px).

## Barvy

| Token | Hodnota | Použití |
|---|---|---|
| `paper` | `#ECEFF1` | pozadí stránky, hlavička tabulky |
| `surface` | `#FFFFFF` | tabulky, formuláře, dialogy |
| `ink` | `#101418` | text, primární tlačítko (výplň), fokus, průběh |
| `inkMuted` | `#56606A` | popisky, sekundární text, pevná část domény |
| `rule` | `#D2D8DE` | linky 1px, okraje |
| `signal` | `#FFD21F` | jen výplň a pruhy: aktuální verze, aktivní položka lišty, hover primárního tlačítka. Nikdy jako text na světlé ploše. |
| `ok` | `#17703F` | úspěch |
| `error` | `#C2261B` | chyby, destruktivní akce |
| `rail` | `#101418` | postranní lišta, text `#E7EBEE`, popisky `#8D98A3` |

Kontrast textu nejméně 4.5:1. Jen světlý režim.

## Typografie

- **Archivo** pro UI, **JetBrains Mono** pro data: subdomény, čísla verzí, časy, loginy,
  cesty souborů, kódy pravidel, log kroků. Self-hosted přes `@fontsource`, žádné CDN.
  Archivo má těsné mezery mezi slovy, proto `word-spacing: 0.08em`.
- Všechny velikosti v rem vůči 16px: základ 0,875rem, tabulky 0,8125rem. Kořen je 106,25 % (17px), takže
  základ vychází asi 15px, `font-variant-numeric: tabular-nums`.
- Nadpisy stránek 1,875rem (asi 32px při kořenu 17px), váha 600, bez velkých písmen. Popisky sloupců a sekcí 11px v mono, velká písmena,
  prostrkání 0.08em, `inkMuted`, v hlavičce tabulky `ink`.

## Prvky

- **Postranní lišta:** od 1200px vlevo po celé výšce (užší desktop by nepojal tabulky), `rail`. Nahoře žlutý čtvereček a `portál
  prototypů` v mono, pod tím `*.<doména>`. Pod ní „Prototypy“ a „Historie nasazení“, aktivní
  se světlejším pozadím a pruhem 3px `signal` vlevo. Dole login uživatele a „Odhlásit“.
  Na užším okně je táž lišta nahoře v jednom řádku.
  Data v mono mají `word-spacing: normal`, rozvolnění mezer patří jen k Archivu.
- **Obsah:** zarovnaný vlevo, plynulá šířka do 110rem, okraje rostou s oknem. Od 1920px šířky se
  celé UI zvětší (kořenová velikost písma 112,5 %, od 2400px 118,75 %), proto velikosti písma v rem.
- **Nadpis stránky:** 1,875rem, váha 600, pod ním linka 2px `ink`.
- **Tabulky:** bílé s okrajem `rule`, hlavička na `paper` s linkou 1px `ink`, popisky sloupců v mono. Bez zebry, vodorovné linky 1px `rule`, hover řádek lehce prosvítí žlutou. Subdoména
  jako odkaz v mono s `↗`.
- **Tlačítka:** ostré rohy, bez stínu. Primární plná `ink`, text `paper`, při najetí `signal` s textem `ink`. Sekundární obrys `ink`.
  Destruktivní obrys `error`. Globálně `elevation: 0`.
- **Verze:** `v3` v mono. Aktuální verze má vlevo 3px pruh `signal` a štítek `AKTUÁLNÍ` (11px,
  velká písmena, výplň `signal`, text `ink`).
- **Pole subdomény:** jeden řádek, vstup a hned za ním pevná přípona `.<doména>` v mono `inkMuted`,
  vizuálně jako jedno pole.
- **Výběr archivu:** obdélník s čárkovaným okrajem 1px, text „Přetáhněte .zip nebo vyberte soubor“,
  po výběru název a velikost v mono. Bez ikony mráčku.
- **Chyby kontroly:** seznam, každý řádek: kód pravidla v mono rámečku (`K5`), cesta souboru v mono,
  hláška. Nad seznamem počet chyb.
- **Průběh nasazení:** během požadavku „Probíhá nasazení“, linka 4px `ink` podle odeslaných
  bajtů a čas od začátku. Po dokončení log kroků v mono, řádky číslované `01`, `02`..., stav `ok` /
  `chyba` barvou `ok` / `error`, detail pod krokem. Nahoře výsledek jednou větou a odkaz na prototyp.
- **Prázdný stav:** jedna věcná věta a akce, nic víc.
- **Dialog smazání:** text ze zadání UC-04, subdoména v mono, tlačítka „Zrušit“ a „Smazat prototyp“
  (destruktivní).

## Texty

Česky, věcně, krátce. Hlášky z backendu se zobrazují tak, jak přišly. Časy `1. 11. 2026 14:05`.
Velikosti `12,4 MB`.

## Rozsah

Desktop, Chrome a Firefox (NFR-08). Od 1024px šířky se nic nesmí rozbít, na monitorech 2K a větších
obsah využije šířku.
