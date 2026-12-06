# Otevřené otázky

Otázky, na které subagent narazil a vyřešil předpokladem. Jen doplňovat. Odpověď se připíše pod otázku.

Formát:

```
## Q-NNN <ticket> <otázka>
**Předpoklad:** ...
**Odůvodnění:** ...
**Dopad, když neplatí:** ...
**Odpověď:** (doplní se)
```

## Q-F01-1 F01 Jak se přihlásit při vývoji přes Vite dev server?
**Předpoklad:** přes proxy funguje `/auth/dev-login` (cookie se nastaví na host Vite, protože odpověď
jde přes proxy). Plné OIDC přihlášení přes Vite nefunguje, callback míří na adresu backendu a cookie
vznikne tam. Bez backendu stačí `VITE_MSW=true`.
**Odůvodnění:** redirect URI v Keycloaku určuje B02, FE ho nemá jak ovlivnit.
**Dopad, když neplatí:** README F01 musí popsat jiný postup, případně backend přidá Vite host mezi redirect URI.
**Odpověď:** (doplní se)

## Q-B01-1 B01 Je 1 GB v NFR-04 1000^3, nebo 1024^3 bajtů?
**Předpoklad:** 1024^3 = 1 073 741 824 B (výchozí `MAX_ARCHIVE_BYTES`, test výchozích hodnot).
**Odůvodnění:** FE (F01) zobrazuje velikosti v násobcích 1024, limit pak v UI vyjde přesně „1 GB“.
**Dopad, když neplatí:** změnit výchozí hodnotu a jeden test, limit je o 7 % nižší.
**Odpověď:** (doplní se)

## Q-B01-2 B01 Jsou SMTP a webhook Slacku povinné proměnné?
**Předpoklad:** ne. T5 kap. 5 říká „nastaví správce“, plán říká, že prázdná konfigurace znamená jen log.
Bez `SMTP_HOST` není povinné ani `SMTP_FROM`.
**Odůvodnění:** lokální vývoj a demo bez Gmailu a Slacku, SVC-07 a SVC-09 se smí simulovat (T5 kap. 2).
**Dopad, když neplatí:** přidat proměnné mezi povinné v `loadConfig` a do testů.
**Odpověď:** (doplní se)

## Q-F01-2 F01 Smí se `AUTH_DEV_LOGIN=true` používat pro lokální vývoj FE přes Vite?
**Předpoklad:** ano, lokálně (ne v produkci). `frontend/README.md` na tom staví přihlášení přes proxy
(viz Q-F01-1). `.env.example` ale u proměnné píše „Integration tests only“.
**Odůvodnění:** plné OIDC přes Vite nefunguje, jiná cesta k session na adrese Vite není.
Předpokládá se i to, že `/auth/dev-login` přesměruje relativně (`302 /`); při absolutní adrese
backendu je potřeba po přihlášení otevřít `http://localhost:5173/` ručně, README to uvádí.
**Dopad, když neplatí:** vývoj FE proti backendu jen přes `VITE_MSW=true` nebo přes sestavený FE
servírovaný backendem.
**Odpověď:** (doplní se)
