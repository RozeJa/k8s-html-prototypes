# R01a Opravy po review R01

**Zadání:** NFR-08, `docs/design.md`
**Závisí na:** R01

## Cíl

Odstranit nálezy review R01 (kolo 1).

## Rozsah

1. Postranní lišta až od 1200px (`lg`), pod tím nahoře. Na 1024px se tabulky verzí a historie vejdou.
2. Kód pravidla v seznamu chyb kontroly bez zaoblení.
3. Pruh aktuální verze: odsazení 12.5px, čísla verzí lícují.
4. Linka výsledku nasazení 4px jako průběh, komentář v `DeployProgress` podle skutečnosti.
5. Při přetahování archivu text `ink` na žluté (kontrast aspoň 4,5:1).
6. `docs/design.md`: velikosti v rem, lišta od 1200px.
7. Data v mono bez rozvolněných mezer mezi slovy (`monoText`).
8. Záznam do `docs/decisions-log.md` s `Kdo` a `Rozhodnutí`, oprava zmínky o Plex Mono.

## Mimo rozsah

Cokoli mimo nálezy review.

## Akceptační kritéria ticketu

1. Na 1024×768 se detail i historie vejdou bez vodorovného posuvníku a bez useknutých tlačítek.
2. AK ticketu R01 dál platí. Testy FE, typecheck, lint a build projdou.

## Testy (píšou se první)

Čistě vizuální opravy, ověřené snímky na 1024, 1280 a 2560px, stávající testy beze změny.

## Pasti a poznámky

## Review
<!-- doplňuje hlavní agent: kolo, verdikt, nevyřešené připomínky -->
- 2026-12-10: opravy ověřil hlavní agent (testy, typecheck, lint, snímky 1024 a 1280px, appka přestavěná přes `--profile app`). Druhé kolo agenta `reviewer` neproběhlo, Jan dal pokyn commitnout.
