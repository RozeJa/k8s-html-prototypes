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
**Pracovní rozhodnutí (oprava B03 po review, hlavní agent, čeká na potvrzení):** souborové vzory
platí i pro jméno složky, `.env/config.json` je zakázané (únik tajemství, SVC-01 „s názvem souboru
nebo složky“). Implementace to drží doslovně pro všechny souborové vzory, nejen `.env*`:
`.env.d/`, `id_rsa.backup/`, `certs.pem/` dají K5 za složku. Složkové vzory `.git/`
a `node_modules/` dál jen pro složky, soubor jménem `node_modules` dá jen K4.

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

## Q-F04-1 F04 Mají odpovědi 409 a 404 u návratu na verzi tělo `{ message }`?
**Předpoklad:** ano, jako ostatní chyby mimo kontrolu archivu (`400 {"message"}`). FE ukáže hlášku
tak, jak přišla.
**Odůvodnění:** `api.md` u `POST /api/prototypes/:id/current-version` uvádí jen stavové kódy.
**Dopad, když neplatí:** FE ukáže obecné „Požadavek selhal (HTTP 409).“; nic nespadne, jen hláška
je méně srozumitelná. Stačí doplnit tělo v B08.
**Odpověď:** (doplní se)

## Q-F04-2 F04 Posílá FE u `DELETE /api/prototypes/:id` bez simulace tělo `{}`, nebo žádné?
**Předpoklad:** obojí musí backend přijmout. Testy F04 připouští obě varianty.
**Odůvodnění:** kontrakt uvádí tělo `{ simulate? }`, ale DELETE bez těla je běžné a API klient
FE posílá tělo jen, když ho dostane.
**Dopad, když neplatí:** když B09 bez těla odpoví 400, FE pošle vždy `{}`.
**Odpověď:** (doplní se)

## Q-B05-1 B05 Jaký formát `from` a `to` přijímá `GET /api/history`?
**Předpoklad:** jen ISO 8601 datum a čas s časovou zónou (`2026-11-01T00:00:00+01:00` nebo
`toISOString()`). Samotné datum, čas bez zóny a jiné formáty dají `400`. Prázdná hodnota = bez filtru.
**Odůvodnění:** `api.md` říká jen „ISO“. Bez zóny by výsledek závisel na časové zóně serveru
(vývojový stroj má Europe/Prague, pod v clusteru UTC), měsíc by se posunul o hodinu. F05 převádí
hranice v místním čase na ISO, posun tedy zná.
**Dopad, když neplatí:** F05 by musela posílat jiný tvar; když má backend přijmout i samotné datum,
musí se určit, v jaké zóně ho chápe, a upravit testy „from jen datum“ a „from bez časové zóny“.
**Odpověď:** (doplní se)

## Q-B05-2 B05 Je `from` po `to` chyba?
**Předpoklad:** ne, `200` s prázdným výsledkem a souhrnem 0/0.
**Odůvodnění:** prázdný interval je platný dotaz, `api.md` mezi chybami validace nic takového
neuvádí. Přehozené hranice má hlídat formulář F05.
**Dopad, když neplatí:** test „from po to vrátí prázdný výsledek“ se změní na `400`.
**Odpověď:** (doplní se)

## Q-B05-3 B05 Nesoulad fixtures FE s `api.md` u čtecího API
**Předpoklad:** tvary typů ve `frontend/src/api/types.ts` a fixtures odpovídají `api.md` beze
zbytku (config, seznam, detail, historie, subdomény). Rozdíly jsou jen v hodnotách a nic nerozbijí:
časy ve fixtures jsou bez milisekund (`...T13:05:00Z`), backend posílá `toISOString()` (`.000Z`),
FE čas jen parsuje přes `Date`; id ve fixtures nejsou UUID (`p-demo-klient`), backend na takové id
odpoví 404; řazení subdomén a tělo 404 `{ message }` převzal backend z MSW handlerů (decisions-log
B05). Data historie ve fixtures neodpovídají AK-18 (demo-klient v listopadu bez neúspěchu), test
AK-18 na FE si musí data připravit sám.
**Odůvodnění:** porovnání `fixtures.ts`, `handlers.ts` a `types.ts` s `api.md` při psaní testů B05.
**Dopad, když neplatí:** žádný na kontrakt; kdyby FE někde porovnával časy jako řetězce, rozdíl
v milisekundách by se projevil.
**Odpověď:** (doplní se)

## Q-F05-1 F05 Patří den „Do“ ve filtru historie do období?
**Předpoklad:** ano. Od 28. 3. do 29. 3. znamená `[28. 3. 0:00, 30. 3. 0:00)` místního času,
volba měsíce je tak totéž jako Od = 1. a Do = poslední den.
**Odůvodnění:** FR-17 a AK-18 mluví o období a měsíci, ne o hranicích; uživatel čte „do 29. 3.“
včetně toho dne. Kontrakt `[from, to)` zůstává, posun o den dělá FE.
**Dopad, když neplatí:** v FE vypustit přičtení dne a upravit tři testy „období od-do“.
**Odpověď:** (doplní se)

## Q-B06-1 B06 Kam vede odkaz v e-mailu o chybě?
**Předpoklad:** na adresu prototypu `https://<sub>.<doména>/`, stejnou jako `DeployResult.url`.
Volající ji předá v poli `url`.
**Odůvodnění:** zadání SVC-07 odkaz neuvádí, zadání úkolu B06 ho chce. U nové verze a návratu
adresa ukazuje, co je teď aktuální (obnovená verze). U neúspěšného nového prototypu vrátí 404.
**Dopad, když neplatí:** volající předá jinou adresu (např. detail prototypu v portálu), změna jen
v B07 a B08, testy B06 ověřují jen, že předaný odkaz v e-mailu je.
**Odpověď:** (doplní se)

## Q-B06-2 B06 Kdo je „autor“ ve zprávě do Slacku?
**Předpoklad:** jméno uživatele ze session (`name`, bez jména login, Q-B02-4).
**Odůvodnění:** zprávu čte obchod, jméno je pro něj srozumitelnější než login.
**Dopad, když neplatí:** B07 až B09 předají login nebo obojí, `SlackNotifier` se nemění.
**Odpověď:** (doplní se)
