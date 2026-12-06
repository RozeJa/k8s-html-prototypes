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

## Q-B02-1 B02 Vrátit uživatele po přihlášení na původně otevřenou stránku?
**Předpoklad:** ne, callback vždy přesměruje na `/` a SPA cesty bez session na `/auth/login` bez
parametru.
**Odůvodnění:** AK-01 a `api.md` mluví o návratu na `/`; parametr návratu přidává riziko otevřeného
přesměrování.
**Dopad, když neplatí:** `/auth/login?returnTo=` s ověřením na relativní cestu a úprava dvou testů.
**Odpověď:** (doplní se)

## Q-B02-2 B02 Stačí odhlášení smazáním cookie?
**Předpoklad:** ano. Session je jen šifrovaná cookie (žádné ukládání uživatelů, T5 kap. 5), takže
zkopírovaná cookie platí do konce 8 h i po odhlášení.
**Odůvodnění:** interní nástroj, cookie je `HttpOnly` a host-only; seznam odvolaných session by
znamenal stav v DB.
**Dopad, když neplatí:** tabulka odhlášených session nebo krátká platnost s obnovou.
**Odpověď:** (doplní se)

## Q-B02-3 B02 Posílá Gateway v produkci X-Forwarded-Proto: https?
**Předpoklad:** ano (Envoy Gateway ho nastavuje), proto v produkci vznikne `__Host-portal_session`
se `Secure` a `redirect_uri` s `https`.
**Odůvodnění:** viz rozhodnutí „HTTPS, redirect_uri a cookie podle požadavku“.
**Dopad, když neplatí:** cookie bez `Secure` a `redirect_uri` s `http`, který Keycloak odmítne;
ověřit při nasazení (runbook D01).
**Odpověď:** nespoléhat na to. TLS v produkci končí na NPM a Envoy Gateway může `X-Forwarded-Proto`
přepsat na `http`. Se `NODE_ENV=production` je proto spojení vždy HTTPS bez ohledu na hlavičku
(rozhodnutí „B02a V produkci vždy HTTPS bez ohledu na X-Forwarded-Proto“).

## Q-B02-4 B02 Co když firemní IdP nevrátí e-mail nebo jméno uživatele?
**Předpoklad:** každý firemní účet má e-mail i jméno. Když v ID tokenu chybí, přihlášení projde,
jméno se nahradí loginem a e-mail je prázdný řetězec.
**Odůvodnění:** přihlášení nesmí selhat kvůli nepovinnému údaji; login (`preferred_username`) je
povinný, bez něj nejde zapsat autora změny.
**Dopad, když neplatí:** e-mail o chybě (SVC-07) takovému autorovi nepůjde poslat; B06 musí prázdný
e-mail jen zalogovat, případně přihlášení bez e-mailu odmítnout.
**Odpověď:** (doplní se)

## Q-B03-1 B03 Platí souborové vzory K5 i pro názvy složek a rozlišuje K5 velikost písmen?
**Předpoklad:** `.env*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` se porovnávají jen se jménem
souboru, `.git/` a `node_modules/` jen se složkami. Všechny vzory bez ohledu na velikost písmen
(`SERVER.PEM` neprojde).
**Odůvodnění:** SVC-01 říká „s názvem souboru nebo složky“, což čteme jako souborové vzory se soubory
a složkové se složkami. Velikost písmen zadání určuje jen u K4; tajný klíč je tajný i velkými písmeny
a archivy z Windows a macOS velikost písmen nezachovávají spolehlivě.
**Dopad, když neplatí:** úprava porovnání v `ArchiveChecker` a testu K5 `SERVER.PEM`.
**Odpověď:** (doplní se)

## Q-B03-2 B03 Kontroluje K4 soubory uvnitř zakázané složky?
**Předpoklad:** ne. Za zakázanou složku je jedna chyba K5 a její obsah se dál nekontroluje (K6 ano).
**Odůvodnění:** „Za zakázanou složku se hlásí jedna chyba.“ Složka `.git/` má desítky souborů bez
přípony, každý by jinak dal K4 a hlavní chyba by zanikla. AK-07 tomu odpovídá (`node_modules/x.js`
má povolenou příponu).
**Dopad, když neplatí:** test „za složku .git/ jedna chyba“ by čekal i chyby K4.
**Odpověď:** (doplní se)

## Q-B03-3 B03 Mají soubory, které přidává macOS (`.DS_Store`, `__MACOSX/`), výjimku z K4?
**Předpoklad:** ne, `.DS_Store` neprojde K4 jako každý jiný soubor s nepovolenou příponou.
**Odůvodnění:** zadání výjimky nezná a zhotovitel má nahrát sestavený prototyp.
**Dopad, když neplatí:** přidat konfigurovatelný seznam ignorovaných jmen; ignorované soubory by
pak B07 ani neukládal.
**Odpověď:** (doplní se)

## Q-B02-5 B02 Přijme Keycloak při odhlášení prošlý id_token_hint?
**Předpoklad:** ano. ID token platí v Keycloaku minuty, session portálu 8 h, takže při odhlášení
je `id_token_hint` obvykle prošlý. Keycloak u `id_token_hint` ověřuje podpis, ne platnost, jak
dovoluje OpenID Connect RP-Initiated Logout.
**Odůvodnění:** test proti lokálnímu Keycloaku ověřuje jen čerstvý token, posunout čas Keycloaku
v testu nejde.
**Dopad, když neplatí:** Keycloak prošlý hint odmítne chybovou stránkou místo odhlášení; pak hint
posílat jen do vypršení tokenu (`exp` v session), jinak odhlásit s potvrzovací stránkou jako dřív.
**Odpověď:** (doplní se)
Ověřeno reviewerem B02a 2026-12-06 na Keycloaku 26.8.2: prošlý `id_token_hint` (15 s i 140 s po `exp`, i po vypršení SSO session) Keycloak přijme a odhlásí bez potvrzení. Firemní IdP jiné verze může být jiný.

## Q-B03-4 B03 Je archiv se šifrovanou položkou nebo nepodporovanou kompresí platný ZIP (K1)?
**Předpoklad:** ne, takový archiv dostane jen chybu K1 „Soubor není platný archiv ZIP.“
**Odůvodnění:** formálně jde o ZIP, ale portál ho nerozbalí (heslo, metoda jiná než stored
a deflate). Bez odmítnutí v kontrole by selhalo až uložení verze, s neúspěchem v historii
a e-mailem, ačkoli FR-07 chce vadný archiv odmítnout před uložením.
**Dopad, když neplatí:** zvláštní hláška (např. „Archiv je šifrovaný.“) pod K1, nebo vyhodnotit
i ostatní pravidla; úprava `ArchiveChecker.checkEntries`.
**Odpověď:** (doplní se)

## Q-B04-1 B04 Přesměrovat `/docs` na `/docs/`?
**Předpoklad:** ne, `/docs` vrátí 404 (objekt `docs` neexistuje), `index.html` složky se vrací jen
pro cestu končící `/`.
**Odůvodnění:** FR-09 a ticket B04 popisují jen cestu končící `/`. Přesměrování by vyžadovalo další
dotaz do S3 na každý chybějící soubor.
**Dopad, když neplatí:** při 404 zkusit `<cesta>/index.html` a vrátit `301` na `<cesta>/`; test
„/docs bez lomítka vrátí 404“ se změní.
**Odpověď:** (doplní se)
