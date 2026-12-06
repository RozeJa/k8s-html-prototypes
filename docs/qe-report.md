# QE report: akceptační kritéria AK-01 až AK-30 (Q01)

Ověřeno 6. 12. 2026 na commitu `70eb96e` (větev `feat/portal`) jako uživatel v prohlížeči.

**Výsledek: 30 z 30 AK `PROSLO`** (AK-25 jen nad manifesty a kontejnerem, bez clusteru). Mimo AK
jeden nález proti SVC-08 (kap. „Nález mimo AK“), dál nesoulady s modelem TO-BE a postřehy.

## Prostředí a postup

- **Aplikace:** `docker compose --profile app up -d --build --wait`, image `prototypy-portal:local`
  z `Dockerfile`, `read_only`, bez capabilities. `DEMO_FAULTS=true` přes `.env.app`.
- **Přihlášení:** vždy přes Keycloak (`jnovak` / `heslo`), realm `prototypy`. `/auth/dev-login`
  vrací 404 (`AUTH_DEV_LOGIN=false`).
- **Prohlížeče:** Playwright 1.59, Chromium 147.0.7727.15 a Firefox 148.0.2, `locale cs-CZ`,
  `timezoneId Europe/Prague`, okno 1280 x 900. Skripty a archivy jsou v
  `/tmp/claude-1000/s/420581891915/scratchpad/qe/`.
- **Dva úplné běhy od čistého stavu:** Chromium nad databází `prototypy_qe` a bucketem
  `prototypes-qe`, pak Firefox nad `prototypy_qe_ff` a `prototypes-qe-ff`. Stejné skripty, stejné
  výsledky (rozdíly jen v časech a jménu prohlížeče v popisu). Snímky v `docs/qe/` jsou hlavně
  z Chromia, z Firefoxu ty klíčové (`*-firefox.png`), ostatní zůstaly ve scratch adresáři.
- **Samostatná DB:** `DATABASE_URL` služba `app` nastavuje v `environment`, `.env.app` ho
  nepřepíše. Přepis proto vlastním compose souborem mimo repo
  (`-f docker-compose.yml -f compose.qe.yml`). Bucket, `DEMO_FAULTS` a webhook přes `.env.app`.
- **E-maily:** Mailpit API (`/api/v1/messages`), jen zprávy po začátku běhu.
- **Slack:** vlastní stub (kontejner `node:24-alpine` v síti `prototypy_default`,
  `SLACK_WEBHOOK_URL=http://qe-slack:9000/hook`). Ukládá zprávy a na přepínač vrací 500. Zvoleno
  místo logu, aby šel ověřit obsah zprávy i selhání odeslání (AK-17).
- **Úložiště:** S3 API (`ListObjectsV2`, `GetObject`) přímo proti Garage, výpis klíčů před a po.
- **Databáze:** dotazy přes `pg` jen pro kontrolu (počty, `lastVersionNumber`, stav). Historie se
  ověřovala v UI.
- **Data pro AK-18 a AK-20** (aplikace zapisuje čas serveru, dnes je prosinec, historie je
  append-only a trigger zůstal zapnutý):
  - prototypy, verze a soubory vznikly přes UI,
  - znovu založenému `demo-klient` posunut `uploadedAt` verze 1 na 1. 11. 2026 0:30 a verze 2 na
    1. 11. 2026 10:00 (`UPDATE "Version"`, tabulka verzí append-only není),
  - listopad v historii `INSERT` do `HistoryEntry`: `demo-klient` `NOVY_PROTOTYP` v1 `USPECH`
    (1. 11. 0:30), `NOVA_VERZE` v2 `USPECH` (1. 11. 10:00), `NAVRAT_VERZE` v1 `NEUSPECH`
    (20. 11. 14:00), `demo-b` `NOVY_PROTOTYP` v1 `USPECH` (30. 11. 23:30, `pdvorak`),
  - kontrola hranice měsíce: `demo-hranice` 1. 12. 2026 0:15 místního času (30. 11. 23:15 UTC)
    se v listopadu objevit nesmí. Záznam 1. 11. 0:30 (31. 10. 23:30 UTC) v listopadu být musí.
  - ostatní aktivní prototypy z dřívějších AK byly před AK-20 smazány přes UI, aby seznam
    obsahoval jen data z AK-20.
  - `UPDATE "HistoryEntry"` ověřeně selže: `HistoryEntry is append-only, UPDATE is not allowed`.
  - SQL je v `/tmp/claude-1000/s/420581891915/scratchpad/qe/prep-sql.sql`.
- **Názvy prototypů:** AK-12 a AK-27 běžely na `demo-ak12` (AK-11, 14, 17, 22 už posunuly
  `demo-klient` dál), AK-21 na `demo-detail`, AK-28 na `demo-ak28`. Kontroly AK-06 až AK-10 se
  subdoménami `demo-ak06` až `demo-ak10`.
- **Úklid:** profil `app` zastavený a kontejnery odstraněné, `.env.app` smazaný, databáze
  `prototypy_qe*` i buckety `prototypes-qe*` smazané, stub odstraněný. Dev DB, bucket
  `prototypes`, Keycloak a Mailpit beze změny (v Mailpitu přibylo 8 e-mailů z běhů).

## Akceptační kritéria

Snímky jsou v `docs/qe/`, přípona `-chromium` nebo `-firefox` říká prohlížeč. „DB/S3 beze změny“
= počet prototypů, verzí, záznamů historie a objektů v bucketu před a po akci je stejný.

| AK | Výsledek | Důkaz |
|---|---|---|
| AK-01 | PROSLO | Nepřihlášený `/` -> 302 na `localhost:8080/realms/prototypy/...auth` (PKCE), po přihlášení `jnovak` seznam prototypů. `/historie`, `/prototypy/novy` bez session 302 na `/auth/login`, `/api/*` 401 `Nepřihlášen`. `AK-01-keycloak-chromium.png`, `AK-01-seznam-chromium.png` |
| AK-02 | PROSLO | „Nasazeno“, 5 kroků ok, odkaz `demo-klient.proto.localhost`. Anonymní `GET http://demo-klient.proto.localhost:3000/` vrací nahraný `index.html` (200, `text/html`). Detail: historie „Nový prototyp, v1, úspěch“ (`NOVY_PROTOTYP`, 1, `USPECH` v DB). `AK-02-vysledek-chromium.png`, `AK-02-detail-chromium.png`, `AK-02-navstevnik-chromium.png` |
| AK-03 | PROSLO | `Demo_Klient`: „Kontrola neprošla: 1 chyba“, S1. Pole subdomény má dál `Demo_Klient`, popis „Popis, který má zůstat“, archiv je vyprázdněný. DB/S3 beze změny. `AK-03-chromium.png` |
| AK-04 | PROSLO | `www`: S2 „Subdoména www je rezervovaná.“, DB/S3 beze změny. Navíc `portal` -> S2. `AK-04-chromium.png` |
| AK-05 | PROSLO | `demo-klient` (aktivní): S3 „Subdoména je obsazená.“, DB/S3 beze změny. `AK-05-chromium.png` |
| AK-06 | PROSLO | Jen `projekt/index.html`: K3 „V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.“ `AK-06-chromium.png` |
| AK-07 | PROSLO | Najednou 3 chyby: K4 `.env`, K5 `.env`, K5 `node_modules/`. DB/S3 beze změny. Stejně u nové verze existujícího prototypu. `AK-07-chromium.png` |
| AK-08 | PROSLO | Jediná chyba K4 „Soubor src/app.ts má nepovolenou příponu. Nahrajte sestavený prototyp.“ `AK-08-chromium.png` |
| AK-09 | PROSLO | a) archiv 1 200 000 344 B (uložený `video.mp4`): K2 za 4,3 s (Firefox 3,0 s). b) archiv 49,5 MB, rozbaleno 1 548 000 112 B: K2 za 0,6 s. Obojí DB/S3 beze změny. `AK-09a-chromium.png`, `AK-09b-chromium.png` |
| AK-10 | PROSLO | Platný archiv navíc s `../index.html`: jediná chyba K6 „Neplatná cesta ../index.html.“, počet objektů v bucketu beze změny. `AK-10-chromium.png` |
| AK-11 | PROSLO | `demo-klient` v1, v2 (`lastVersionNumber` 2). Formulář nové verze nemá textové pole Subdoména, jen zobrazený host. Výsledek „Nasazeno, verze 3“, aktuální v3, subdoména `demo-klient`, `/` vrací obsah v3. `AK-11-formular-chromium.png`, `AK-11-detail-chromium.png` |
| AK-12 | PROSLO | `demo-ak12` v1, v2 aktuální. Nahrání v3 se simulací „Nedostupnost“: „Nasazení se nezdařilo“, „Prototyp na subdoméně neodpověděl (HTTP 500).“ Kroky: uložení ok, test chyba HTTP 500, obnovení ok, e-mail ok. Verze `[1, 2]`, aktuální 2, `/` vrací v2, klíče v S3 stejné jako před. Historie `NOVA_VERZE` v3 `NEUSPECH` s popisem. E-mail na `jnovak@example.com` „Nasazení prototypu demo-ak12 se nepovedlo“, Slack 0 zpráv. Další nahrání: „Nasazeno, verze 4“. `AK-12-vysledek-chromium.png`, `AK-12-vysledek-firefox.png`, `AK-12-detail-chromium.png` |
| AK-13 | PROSLO | `demo-novy` se simulací „Nedostupnost“: chyba, kroky jako AK-12. Prototyp `SMAZANY`, bez verzí, není v seznamu, bucket beze změny. Historie `NOVY_PROTOTYP` v1 `NEUSPECH`, e-mail ano, Slack nic. Hned nato `demo-novy` znovu: „Nasazeno“. `AK-13-vysledek-chromium.png`, `AK-13-seznam-chromium.png`, `AK-13-znovu-chromium.png` |
| AK-14 | PROSLO | `demo-klient` aktuální v3, u v1 „Nastavit jako aktuální“: „Aktuální je verze 1“, `/` vrací v1, verze `[1, 2, 3]`, žádná nová. Historie „Návrat na verzi, v1, úspěch“. U v1 tlačítko není (0 výskytů). Klíče `v1/` až `v3/` v S3 beze změny. Slack: „Návrat na verzi prototypu https://demo-klient.proto.localhost/ / Aktuální je verze 1 / Autor: Jan Novák / Popis verze: První verze pro klienta“. `AK-14-detail-chromium.png`, `AK-14-detail-firefox.png` |
| AK-15 | PROSLO | Smazání `demo-klient` po potvrzení: návrat na seznam s „Prototyp demo-klient byl smazán.“. `/`, `/styles.css`, `/docs/` vrací 404, pod prefixem `<id>/` 0 objektů, stav `SMAZANY`. Historie 8 -> 9 záznamů, poslední `SMAZANI` `USPECH`. Slack: „Smazání prototypu demo-klient / Autor: Jan Novák“. Obrazovka Historie nemá v tabulce ani na stránce žádné tlačítko ani odkaz. Nový `demo-klient` šel hned založit. `AK-15-seznam-chromium.png`, `AK-15-historie-chromium.png`, `AK-15-znovu-zalozeni-chromium.png` |
| AK-16 | PROSLO | Dialog „Smazat prototyp demo-klient včetně všech verzí? Subdoména se uvolní.“, „Zrušit“: stav `AKTIVNI`, klíče v S3 stejné, historie 7 -> 7, `/` 200. `AK-16-dialog-chromium.png` |
| AK-17 | PROSLO | Nová verze s popisem „Úprava formuláře“: Slack „Nová verze prototypu https://demo-klient.proto.localhost/ / Verze: 4 / Autor: Jan Novák / Popis změny: Úprava formuláře“. Se stubem vracejícím 500: „Nasazeno, verze 5“, krok Slack „chyba“ s textem „webhook vrátil HTTP 500“, historie `NOVA_VERZE` v5 `USPECH`, v logu `WARN [SlackNotifier]`. `AK-17-vysledek-chromium.png`, `AK-17-slack-selhal-chromium.png` |
| AK-18 | PROSLO | Měsíc „Listopad 2026“ (Od 2026-11-01, Do 2026-11-30): 4 záznamy, „4 změny, 1 neúspěšná“. Navíc subdoména `demo-klient`: 3 záznamy, „3 změny, 1 neúspěšná“. `demo-hranice` (1. 12. 0:15) v listopadu není, záznam 1. 11. 0:30 je. Volba subdomény nabízí i smazané (`demo-b`, `demo-stary`, `demo-hranice`). Příprava dat viz výše. `AK-18-listopad-chromium.png`, `AK-18-listopad-demo-klient-chromium.png`, `AK-18-listopad-demo-klient-firefox.png` |
| AK-19 | PROSLO | Anonymně (nový kontext, žádné cookies): `/styles.css` 200 `text/css`, `/docs/` 200 `docs/index.html`, `/neexistuje.css` 404, `http://a.demo-klient.proto.localhost:3000/` 404. `AK-19-docs-chromium.png`, `AK-19-viceurovnovy-host-chromium.png` |
| AK-20 | PROSLO | Seznam: jediný řádek `demo-klient` (odkaz `https://demo-klient.proto.localhost/`), `v2`, `jnovak`, `1. 11. 2026 10:00`. Smazaný `demo-stary` chybí. `AK-20-chromium.png` |
| AK-21 | PROSLO | `demo-detail` v1 až v3, návrat na v2: tabulka verzí 3 řádky (číslo, Nahrál, Nahráno, Popis), u v2 štítek „Aktuální“ a pruh, pod ní historie 4 řádky. `AK-21-chromium.png` |
| AK-22 | PROSLO | `demo-klient` aktuální v3, návrat na v1 se simulací „Nedostupnost“: „Návrat na verzi 1 se nezdařil“, HTTP 500. Aktuální v3, verze `[1, 2, 3]`, `/` vrací v3. Historie `NAVRAT_VERZE` v1 `NEUSPECH`. E-mail „Akce: Návrat na verzi, Verze: 1, Popis chyby: Prototyp na subdoméně neodpověděl (HTTP 500).“, Slack 0. `AK-22-vysledek-chromium.png` |
| AK-23 | PROSLO | Do `.env.app` `RESERVED_SUBDOMAINS=www portal api admin mail test`, `docker compose ... up -d app`. ID image před i po `sha256:c45641bf...` (stejné), `git status` bez změn kódu. Subdoména `test`: S2 „Subdoména test je rezervovaná.“, DB beze změny. Pak hodnota vrácena a restart. `AK-23-chromium.png` |
| AK-24 | PROSLO | UC-01 v obou prohlížečích: přihlášení přes Keycloak, seznam, formulář, alternativa 4a (S1 a 3 chyby archivu), oprava a „Nasazeno“, detail, smazání, historie, neznámá stránka a neexistující prototyp. Výpisy textů (`ak24-chromium.txt`, `ak24-firefox.txt` ve scratch) se liší jen časem, jménem prohlížeče v popisu a tím, že Firefox nevrací text voleb nativního `select`. `lang="cs"`, titulek „Portál prototypů“, žádný anglický text portálu. Keycloak česky (jen jeho `aria-label="languages"` je anglicky). `AK-24-kontrola-*.png`, `AK-24-vysledek-*.png` |
| AK-25 | PROSLO | Jen v rozsahu Q01 (bez clusteru, Q-Q01-1). `kubectl kustomize deploy/k8s` (offline) vyrenderuje Namespace, ServiceAccount, ConfigMap, Deployment, Service, HTTPRoute. Žádná Role, ClusterRole ani binding. `automountServiceAccountToken: false` na ServiceAccount i v podu, `serviceAccountName: portal`. Kód nemá klienta Kubernetes. V běžícím kontejneru: `ls /var/run/secrets/kubernetes.io/serviceaccount` „No such file or directory“, žádné `KUBERNETES_*`, `uid=1000`. AK-02 v tomto kontejneru prošlo. `kubectl auth can-i --list` nelze bez API serveru, zůstává na runbook kap. 5. |
| AK-26 | PROSLO | Smazání `demo-klient` se simulací „Chyba mazání“: „Smazání se nezdařilo“, „Prototyp se nepodařilo smazat. Zkuste smazání zopakovat.“, krok „Mazání souborů v úložišti selhalo.“ Stav `AKTIVNI`, všech 15 objektů zůstalo, prototyp v seznamu. Historie `SMAZANI` `NEUSPECH`, Slack 0, e-mail 0. Opakované smazání bez simulace prošlo (AK-15). `AK-26-vysledek-chromium.png`, `AK-26-vysledek-firefox.png`, `AK-26-seznam-chromium.png` |
| AK-27 | PROSLO | `demo-ak12` aktuální v4, nová verze se simulací „Chyba zápisu“: „Archiv se nepodařilo uložit jako novou verzi. Zápis souborů do úložiště selhal.“ Kroky: uložení chyba, obnovení ok, e-mail ok (test dostupnosti se nevolá). Aktuální v4, verze `[1, 2, 4]`, klíče v S3 stejné, `lastVersionNumber` 5. Historie `NOVA_VERZE` v5 `NEUSPECH` s popisem, e-mail ano, Slack 0. `AK-27-vysledek-chromium.png` |
| AK-28 | PROSLO | `demo-ak28` (`index.html`, `app.js`, `data.json`): nové klíče jen `<id>/v1/app.js`, `<id>/v1/data.json`, `<id>/v1/index.html`. `/app.js` 200 `text/javascript`, `/data.json` 200 `application/json`, tělo bajtově shodné s archivem. Odpovědi mají `X-Content-Type-Options: nosniff`. `AK-28-data-json-chromium.png` |
| AK-29 | PROSLO | `archiv.zip` se signaturou RAR5, subdoména `Demo_Klient`: přesně 2 chyby S1 a K1 „Soubor není platný archiv ZIP.“, nic dalšího, DB/S3 beze změny. `AK-29-chromium.png` |
| AK-30 | PROSLO | Popis 501 znaků vložením i psaním: pole drží 500 znaků, čítač „500 / 500“, u nového prototypu i nové verze. API s 501 znaky: 400 „Popis změny smí mít nejvýš 500 znaků.“ `AK-30-novy-chromium.png`, `AK-30-verze-chromium.png` |

Navíc: obrazovka průběhu (T5 kap. 6) při archivu 286 MB ukazuje „Probíhá nasazení“ a „odesláno
65,2 MB z 286,1 MB“, pak výsledek (`UC-01-probiha-nasazeni-chromium.png`).

E-maily za oba běhy: přesně 8 (AK-12, AK-13, AK-22, AK-27 dvakrát), všechny na
`jnovak@example.com`, žádný po úspěchu ani po neúspěšném smazání. Slack: zprávy jen po úspěšných
změnách, 2 neúspěšné odeslání jsou ty ze stubu v AK-17.

## Nález mimo AK

### N1 Při smazání uživatel nevidí upozornění, že záznam v historii chybí (SVC-08)

T5 SVC-08: když zápis do historie selže, „změna zůstane provedená, chyba se zaloguje a uživatel vidí
upozornění, že záznam v historii chybí“. U nového prototypu, nové verze a návratu to platí, u
smazání ne. Po úspěšném smazání FE přejde na seznam a z výsledku předá jen subdoménu
(`PrototypeDetailPage`, `onSuccess` u `SMAZANI`/`USPECH`, `DeletedState { deleted }`), `warnings`
i kroky zahodí. Selhání zprávy do Slacku u smazání uživatel také nevidí (to zadání nevyžaduje, jen
pro úplnost).

**Kroky k reprodukci** (ověřeno v Chromiu nad dočasnou DB `prototypy_qe_svc08`, poté smazanou):

1. Profil `app` s vlastní databází, přihlásit se jako `jnovak`, založit `demo-svc08`.
2. V té databázi přidat trigger, který zápis do historie odmítne:
   `CREATE FUNCTION qe_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'qe'; END $$;`
   `CREATE TRIGGER qe_fail BEFORE INSERT ON "HistoryEntry" FOR EACH ROW EXECUTE FUNCTION qe_fail();`
3. Pro srovnání nahrát novou verzi: výsledek „Nasazeno, verze 2“ a žluté upozornění „Záznam
   v historii se nepodařilo zapsat.“, krok 04 „chyba“. Správně.
4. Detail `demo-svc08` -> „Smazat prototyp“ -> potvrdit.

**Očekáváno:** prototyp smazán a uživatel vidí upozornění „Záznam v historii se nepodařilo zapsat.“
**Skutečnost:** seznam jen s „Prototyp demo-svc08 byl smazán.“, žádné upozornění. V logu
`ERROR [DeployOutcome] History entry SMAZANI USPECH of ...`, v historii záznam `SMAZANI` chybí.
Snímek `docs/qe/SVC-08-smazani-bez-upozorneni-chromium.png`.

Dopad: správce nemá smazání v historii a nikdo o tom neví, kromě logu. Návrh opravy na FE:
předat seznamu i `warnings` (případně neúspěšné kroky) a zobrazit je u hlášky o smazání.

## Nesoulady procesu a aplikace

Srovnání s `docs/zadani/T4-to-be.bpmn` a průvodní zprávou T4. Shoda: aplikace provádí celou dráhu
„Portál prototypů“ a v odpovědi nasazení pojmenovává kroky přesně podle úloh BPMN (všech 9 názvů
ověřeno v UI). Úlohy dráhy „Zhotovitel“ v aplikaci: „Nahrát archiv prototypu“ (formuláře Nový
prototyp a Nová verze), „Vybrat verzi k obnovení“ (tlačítko „Nastavit jako aktuální“), „Potvrdit
smazání prototypu“ (dialog). Celé UC-01 až UC-04 zvládne jeden člověk bez správce a bez čekání,
jak slibuje T4 („nasazení proběhne bez správce“).

| Prvek TO-BE | V aplikaci | Nesoulad nebo dopad |
|---|---|---|
| Roztřídit požadavek (Business Rule Task, DMN), brány „Schválení obchodem potřeba?“ a „Schváleno?“, „Požádat obchod o schválení“, „Rozhodnutí obchodu přijato“, konec „Požadavek zamítnut“ | mimo aplikaci (T5 kap. 1, FR-19 a FR-20 jako W) | Portál neví, jestli schválení proběhlo. Kdokoli přihlášený založí nebo smaže libovolný prototyp (i cizí), schválení je jen organizační pravidlo. Model počítá se schválením jako s bránou procesu. |
| Zpráva „Rozhodnutí a subdoména“ | subdoménu zhotovitel přepíše do formuláře | Portál neověří, že jde o subdoménu schválenou obchodem. Překlep, který splní S1 až S3, vytvoří jiný prototyp. |
| Brána „Typ požadavku?“ | čtyři vstupy na dvou obrazovkách: „Nový prototyp“ na seznamu, „Nahrát novou verzi“, „Nastavit jako aktuální“ a „Smazat prototyp“ v detailu | Sloučená větev „Nový prototyp nebo nová verze“ jsou v aplikaci dva formuláře. Odpovídá T5 kap. 9, jen na vědomí. |
| Brána „Kontroly prošly?“ větev Ne | chyby ve formuláři, subdoména a popis zůstanou, archiv znovu | Shoda. Neprošlá kontrola se ale nikam nezapisuje (FR-16 výslovně), takže správce z historie nezjistí, kolik chyb kontroly zachytily. T4 kap. 5 uvádí u neúspěšných nasazení, že „chyby archivu zachytí kontrola při nahrání“, změřit to nejde. |
| „Uložit archiv jako novou verzi“ -> „Otestovat dostupnost“ | při chybě zápisu test přeskočí a jde rovnou na obnovení a e-mail (AK-27) | Model z uložení vede jen na test, chybovou větev nemá. T5 SVC-02 ji bere jako neúspěšný test; v UI krok „Otestovat dostupnost“ chybí. |
| „Obnovit předchozí stav a zapsat chybu do historie“ | maže i soubory neúspěšné verze v S3 | Model má asociaci jen na historii. T5 to přiznává. |
| „Smazat prototyp a uvolnit subdoménu“ | přidává chybovou větev: `SMAZANI` `NEUSPECH`, chyba v UI, bez e-mailu a bez obnovy (AK-26) | V modelu smazání selhat nemůže a končí vždy „Změna provedena, obchod informován“. Neúspěšné smazání v aplikaci končí bez koncové události modelu a mimo cestu „Prototyp dostupný?“. |
| „Odeslat notifikaci do Slacku“ -> konec „Změna provedena, obchod informován“ | selhání odeslání změnu nevrací, krok „chyba“ v UI, `WARN` v logu (AK-17) | Koncová událost pak neplatí: obchod informován není, opakování ani záznam v historii nevzniká. U smazání to uživatel nevidí vůbec (N1). Zpráva „Odkaz a popis změny“ tak není zaručená. |
| „Zapsat změnu do historie nasazení“ | selhání je jen upozornění, změna platí (SVC-08) | Historie, ze které T4 měří metriky, může být neúplná. U smazání bez upozornění (N1). |
| „Otestovat dostupnost na subdoméně“ přes veřejnou adresu | lokálně `AVAILABILITY_CHECK_BASE_URL=http://localhost:3000` s hlavičkou Host, v `deploy/k8s` prázdné = veřejná adresa | Lokální ověření neprochází DNS, TLS ani proxy, ty ověří až smoke test v runbooku. Simulace „Nedostupnost“ je uvnitř procesu portálu (obsluha vrací 500). |
| Datové úložiště „Historie nasazení“ | navíc akce `SMAZANI` s `NEUSPECH` | Model takový výsledek nezná, metriky ho musí brát jako neúspěšnou změnu bez obnovy. |
| Role: správce v běžném průchodu není | správce má v aplikaci stejná práva (T5) | Shoda se zadáním, jen na vědomí: správce může nasazovat i mazat. |
| FR-21 (zámek proti souběžným změnám, priorita W) | změny jednoho prototypu běží po jedné, při přetížení 503 (B08a) | Zadání vs aplikace: aplikace realizuje požadavek označený „won't“. Neškodí, ale v trasovatelnosti T5 chybí. |

## Postřehy

Mimo AK, seřazené podle odhadované důležitosti.

1. **Hláška S1 je stejná pro všechna porušení.** 64 znaků, `-demo` i `demo-mezera ` (mezera na
   konci) dostanou „Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.“ U délky
   a pomlčky na kraji uživatel z hlášky nepozná, co opravit. Mezera na konci se neořízne, ačkoli
   vznikne snadno vložením ze schránky.
2. **Odkaz v e-mailu o neúspěšném založení vede na neexistující prototyp.** AK-13: „Odkaz:
   https://demo-novy.proto.localhost/“, prototyp ale byl vrácen a subdoména vrací 404.
3. **Text zprávy do Slacku:** „*Nový prototyp* prototypu https://...“ a „*Smazání* prototypu
   demo-klient“ zní zdvojeně. Autor ve Slacku je jméno („Jan Novák“), v historii a v UI login
   (`jnovak`). Obchod v historii stejné jméno nenajde.
4. **Volba simulace zůstává nastavená.** V detailu po neúspěšném návratu zůstane „Nedostupnost“
   a další klik „Nastavit jako aktuální“ chybu nasimuluje znovu. Stejně formulář po neúspěchu
   (soubor i simulace zůstanou). Dialog smazání se nuluje. Jen pro předvedení, ale snadno se splete.
5. **Po přihlášení z hlubokého odkazu** (`/historie`, detail) skončí uživatel na seznamu, původní
   adresa se ztratí.
6. **Archiv z macOS** (Finder „Komprimovat“) obsahuje `.DS_Store` a `__MACOSX/`. Ověřeno: K4
   u `.DS_Store` s radou „Nahrajte sestavený prototyp.“, která tu nepomůže. `__MACOSX/._index.html`
   by kontrolou prošel a uložil se. Podle zadání správně, pro uživatele Macu matoucí.
7. **Návštěvník prototypu:** `/docs` bez lomítka vrací 404 (běžné servery přesměrují na `/docs/`),
   404 je anglické „Not Found“ jako `text/plain`. Zadání chování bez lomítka neurčuje.
8. **Odkazy na prototyp v lokálním profilu nefungují:** UI, e-mail i Slack vedou na
   `https://<sub>.proto.localhost/` bez portu 3000, lokálně je jen HTTP na 3000. V produkci v pořádku.
9. **Datum v Historii:** pole Od/Do jsou nativní `type="date"` a v testovacích prohlížečích ukazují
   `11/01/2026` (formát podle jazyka prohlížeče, ne stránky). V česky nastaveném prohlížeči bude
   formát český; na skutečném českém Chrome neověřeno. Čas v tabulkách nemá úvodní nulu hodin
   („0:30“ vedle „10:00“), v mono sloupci pak nelícuje.
10. **Nadpis „Výsledek nasazení“** i u návratu a neúspěšného smazání. Pole subdomény se při chybě
    S1 až S3 nezvýrazní, chyba je jen v seznamu pod tlačítkem.
11. **Řádek seznamu otevírá detail**, odkaz v něm otevírá prototyp v novém panelu. Klikatelnost
    řádku je vidět až po najetí myší.
12. **Dokumentace:** `docs/plan.md` uvádí `imagePullPolicy: IfNotPresent`, manifest i runbook mají
    `Never`. README tvrdí, že vlastní hodnoty jdou do `.env.app`; neplatí pro `DATABASE_URL`,
    `S3_ENDPOINT`, `SMTP_*` a další z `environment` (README to zmiňuje jen obecně).
13. **AK pracují s hodnotami výčtů** (`NOVY_PROTOTYP`, `USPECH`), UI ukazuje české popisky („Nový
    prototyp“, „úspěch“). V pořádku podle NFR-08, při předvedení AK je dobré to říct.

## Co ověřeno nebylo

- `kubectl auth can-i` za servisní účet a celé nasazení v clusteru (AK-25, runbook kap. 5).
- SVC-01 při nedostupné databázi („Kontrolu nelze dokončit, zkuste to znovu.“), selhání samotného
  obnovení (SVC-06) a 503 při zámku: nejsou v AK a nejdou vyvolat z UI.
- Nahrání a nasazení skutečně 1 GB archivu (jen 286 MB, nad 1 GB jen odmítnutí K2).
- Skutečný Gmail a Slack (jen Mailpit a stub).
