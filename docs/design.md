# Vizuální styl FE

Portál je evidence verzí a deník nasazení. Má působit jako přesný pracovní nástroj, ne jako
SaaS dashboard ani generická AI aplikace. Hustá, čitelná data, papír a inkoust, jedna signální barva.

## Zakázáno

Gradienty, glassmorphism, emoji, fialová a indigo, velké zaoblené karty se stíny, hero sekce,
uvítací texty („Vítejte zpět“), centrovaný marketingový layout, font Inter, ikony jisker,
ilustrace v prázdných stavech, výchozí vzhled MUI (modrá primární, elevation, zaoblení 4px).

## Barvy

| Token | Hodnota | Použití |
|---|---|---|
| `paper` | `#F3F0E8` | pozadí stránky |
| `surface` | `#FBFAF6` | tabulky, formuláře, dialogy |
| `ink` | `#16150F` | text, primární tlačítko (výplň) |
| `inkMuted` | `#6B675C` | popisky, sekundární text, pevná část domény |
| `rule` | `#D8D3C4` | linky 1px, okraje |
| `signal` | `#E2531B` | aktuální verze, fokus, průběh nahrávání. Střídmě. |
| `ok` | `#2F6B3A` | úspěch |
| `error` | `#B42318` | chyby, destruktivní akce |

Kontrast textu nejméně 4.5:1. Jen světlý režim.

## Typografie

- **IBM Plex Sans** pro UI, **IBM Plex Mono** pro data: subdomény, čísla verzí, časy, loginy,
  cesty souborů, kódy pravidel, log kroků. Self-hosted přes `@fontsource`, žádné CDN.
- Základ 14px, tabulky 13px, `font-variant-numeric: tabular-nums`.
- Nadpisy stránek 22px, váha 600, bez velkých písmen. Popisky sloupců a sekcí 11px, velká písmena,
  prostrkání 0.06em, `inkMuted`.

## Prvky

- **Horní lišta:** tenká, na `paper` s linkou dole. Vlevo `portál prototypů` v Plex Mono a vedle
  `*.<doména>` v `inkMuted`. Pod ní textové záložky „Prototypy“ a „Historie nasazení“, aktivní
  podtržená 2px `ink`. Vpravo login uživatele a „Odhlásit“.
- **Obsah:** zarovnaný vlevo, max. šířka 1120px.
- **Tabulky:** bez karet a bez zebry, vodorovné linky 1px `rule`, hover lehce ztmaví řádek. Subdoména
  jako odkaz v mono s `↗`.
- **Tlačítka:** zaoblení 2px, bez stínu. Primární plná `ink`, text `paper`. Sekundární obrys `ink`.
  Destruktivní obrys `error`. Globálně `elevation: 0`.
- **Verze:** `v3` v mono. Aktuální verze má vlevo 3px pruh `signal` a štítek `AKTUÁLNÍ` (11px,
  velká písmena).
- **Pole subdomény:** jeden řádek, vstup a hned za ním pevná přípona `.<doména>` v mono `inkMuted`,
  vizuálně jako jedno pole.
- **Výběr archivu:** obdélník s čárkovaným okrajem 1px, text „Přetáhněte .zip nebo vyberte soubor“,
  po výběru název a velikost v mono. Bez ikony mráčku.
- **Chyby kontroly:** seznam, každý řádek: kód pravidla v mono rámečku (`K5`), cesta souboru v mono,
  hláška. Nad seznamem počet chyb.
- **Průběh nasazení:** během požadavku „Probíhá nasazení“, tenká 2px linka `signal` podle odeslaných
  bajtů a čas od začátku. Po dokončení log kroků v mono, řádky číslované `01`, `02`..., stav `ok` /
  `chyba` barvou `ok` / `error`, detail pod krokem. Nahoře výsledek jednou větou a odkaz na prototyp.
- **Prázdný stav:** jedna věcná věta a akce, nic víc.
- **Dialog smazání:** text ze zadání UC-04, subdoména v mono, tlačítka „Zrušit“ a „Smazat prototyp“
  (destruktivní).

## Texty

Česky, věcně, krátce. Hlášky z backendu se zobrazují tak, jak přišly. Časy `1. 11. 2026 14:05`.
Velikosti `12,4 MB`.

## Rozsah

Desktop, Chrome a Firefox (NFR-08). Od 1024px šířky se nic nesmí rozbít.
