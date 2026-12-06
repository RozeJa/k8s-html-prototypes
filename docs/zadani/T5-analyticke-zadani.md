# Portál prototypů - analytické zadání aplikace

## 1. Účel a rozsah

Aplikace **Portál prototypů** realizuje automatickou část procesu z modelu TO-BE (Ú4): zhotovitel nahraje archiv `.zip` se statickým prototypem, portál ho zkontroluje, uloží jako novou verzi do úložiště S3, ověří dostupnost na subdoméně, zapíše změnu do historie a upozorní obchodní oddělení. Portál zároveň vrací obsah prototypů návštěvníkům podle subdomény v požadavku.

**Zdroje požadavků** (sloupec „Zdroj“ v katalogu):

- **TO-BE** - model TO-BE z Ú4 (úlohy, brány, datová úložiště),
- **Ú4** - průvodní zpráva k TO-BE (optimalizační zásahy, metriky, rozhodnutí o kontrolách),
- **Ú3** - analýza AS-IS (problémová místa),
- **DMN** - rozhodovací tabulka „Triáž požadavku“,
- **tým** - technická rozhodnutí týmu, která model ani Ú4 neurčují.

**Mimo rozsah aplikace:**

- **Schválení obchodem** nového prototypu a smazání probíhá předem a mimo portál, obchod se do portálu nepřihlašuje. Obchod sdělí zhotoviteli i subdoménu nového prototypu.
- **Triáž požadavku** (úloha „Roztřídit požadavek“) je v modelu TO-BE krok zhotovitele, ne portálu: podle typu požadavku a tabulky DMN rozhodne, jestli potřebuje schválení obchodu. V portálu typu požadavku odpovídá volba akce (nový prototyp, nová verze, návrat, smazání).
- **Jednorázové nastavení infrastruktury** (wildcard záznam v DNS, certifikát, směrování subdomén na portál) a změny portálu samotného jdou přes pull request s review jako jiné změny infrastruktury.

**Role:**

| Role | Vztah k aplikaci |
|---|---|
| Zhotovitel prototypu | přihlášený uživatel, provádí všechny ruční úlohy |
| Správce infrastruktury | vlastník procesu, provozuje portál a z historie nasazení vyhodnocuje metriky, v aplikaci má stejná práva jako zhotovitel |
| Obchodní oddělení | nepřihlašuje se, dostává notifikaci o provedené změně |
| Návštěvník prototypu (klient) | bez přihlášení si prohlíží prototyp na jeho subdoméně |

**Typy úloh.** V modelu TO-BE jsou typované jen triáž (Business Rule Task) a odesílací úlohy (Send Task), ostatní úlohy jsou obecné. Pro aplikaci se mapují podle dráhy: v dráze Zhotovitel prototypu jsou to User Tasky, v dráze Portál prototypů Service Tasky. Úplný seznam úloh s typem a vazbou na požadavky je v kap. 9.

## 2. Funkční požadavky

Priorita podle MoSCoW: **M** must, **S** should, **C** could, **W** won't.

| ID | Požadavek | Zdroj | Priorita | Úloha TO-BE |
|---|---|---|---|---|
| FR-01 | Portál je přístupný jen po přihlášení firemním účtem (SSO). Nepřihlášeného uživatele přesměruje na firemní přihlášení. | Ú4 (proč lze vypustit review) | M | všechny User Tasky |
| FR-02 | Úvodní obrazovka zobrazí seznam aktivních prototypů: subdoména jako odkaz, číslo aktuální verze, kdo a kdy nahrál aktuální verzi. | Ú4 (cílový stav v kostce), tým (sloupce seznamu) | M | Nahrát archiv prototypu, Vybrat verzi k obnovení, Potvrdit smazání prototypu |
| FR-03 | Uživatel založí nový prototyp formulářem s polem subdomény ve tvaru `[______].<doména>` (doména je pevná a nedá se měnit), výběrem souboru `.zip` a nepovinným popisem změny (nejvýš 500 znaků). | TO-BE, Ú4 (prevence chyb), tým (limit popisu) | M | Nahrát archiv prototypu |
| FR-04 | Uživatel nahraje novou verzi k vybranému prototypu: jen archiv a nepovinný popis změny (nejvýš 500 znaků). Subdoménu formulář nenabízí a nová verze ji nemění. | TO-BE, Ú4 (prevence chyb), tým (limit popisu) | M | Nahrát archiv prototypu |
| FR-05 | Portál zkontroluje archiv podle pravidel K1-K6 (kap. 6, SVC-01). | Ú4 (automatizace), tým (upřesnění pravidel) | M | Zkontrolovat archiv a subdoménu |
| FR-06 | U nového prototypu portál zkontroluje subdoménu podle pravidel S1-S3 (kap. 6, SVC-01). | Ú4 (automatizace) | M | Zkontrolovat archiv a subdoménu |
| FR-07 | Když kontrola neprojde, portál vypíše ve formuláři všechny nalezené chyby najednou (pravidlo, soubor, srozumitelná hláška) a nic neuloží. Formulář si ponechá zadanou subdoménu a popis změny, uživatel vybere opravený archiv. | TO-BE (brána „Kontroly prošly?“) | M | Zkontrolovat archiv a subdoménu |
| FR-08 | Zkontrolovaný archiv portál rozbalí do úložiště jako novou verzi s číslem o 1 vyšším než `posledni_cislo_verze` a nastaví ji jako aktuální. Čísla verzí se v rámci prototypu neopakují, ani čísla neúspěšných verzí se znovu nepoužijí. | TO-BE | M | Uložit archiv jako novou verzi |
| FR-09 | Požadavek na `https://<subdoména>.<doména>/<cesta>` vrátí soubor z aktuální verze prototypu, kořen `/` vrátí `index.html`, cesta končící `/` vrátí `index.html` dané složky. Neexistující prototyp nebo soubor a host s více úrovněmi (`a.b.<doména>`) vrátí 404. Prototypy jsou veřejné bez přihlášení. | Ú4 (wildcard, mapování subdomény na složku), tým (chování cest a 404) | M | Otestovat dostupnost na subdoméně (předpoklad) |
| FR-10 | Detail prototypu zobrazí seznam verzí (číslo, kdo, kdy, popis změny, označení aktuální) a historii změn prototypu. | TO-BE | M | Vybrat verzi k obnovení, Nahrát archiv prototypu, Potvrdit smazání prototypu |
| FR-11 | Uživatel nastaví jako aktuální jinou než aktuální verzi. Nevzniká nová verze a soubory se nekopírují. | TO-BE, Ú4 | M | Nastavit vybranou verzi jako aktuální |
| FR-12 | Uživatel smaže prototyp po potvrzení v dialogu. Portál odstraní soubory všech verzí z úložiště a uvolní subdoménu, záznamy v historii zůstanou. | TO-BE | M | Potvrdit smazání prototypu, Smazat prototyp a uvolnit subdoménu |
| FR-13 | Po uložení verze nebo návratu na verzi portál otestuje dostupnost prototypu na jeho subdoméně (SVC-05). | TO-BE, Ú4 | M | Otestovat dostupnost na subdoméně |
| FR-14 | Když test dostupnosti selže, portál obnoví stav před změnou (SVC-06), zapíše neúspěch do historie a zobrazí uživateli chybu. | TO-BE (brána „Prototyp dostupný?“) | M | Obnovit předchozí stav a zapsat chybu do historie |
| FR-15 | Při neúspěšném testu dostupnosti (včetně selhání uložení verze nebo změny aktuální verze) portál pošle autorovi změny e-mail s popisem chyby. | TO-BE | M | Poslat e-mail o chybě autorovi změny |
| FR-16 | Každou provedenou i neúspěšnou změnu (nový prototyp, nová verze, návrat, smazání) portál zapíše do historie nasazení: kdo, kdy, prototyp, akce, verze, výsledek. Neprošlá kontrola (SVC-01) změnou není a do historie se nezapisuje. | TO-BE, Ú4 (vlastník a měření) | M | Zapsat změnu do historie nasazení, Obnovit předchozí stav a zapsat chybu do historie, Smazat prototyp a uvolnit subdoménu |
| FR-17 | Obrazovka Historie nasazení zobrazí všechny záznamy s filtrem podle prototypu (podle subdomény, včetně smazaných prototypů) a období a souhrn za období: počet změn a počet neúspěšných. Slouží správci k měsíčnímu vyhodnocení metrik. | Ú4 (vlastník a měření), Ú3 (proces se neměří) | S | datové úložiště Historie nasazení |
| FR-18 | Po každé úspěšné změně portál pošle do kanálu obchodu ve Slacku zprávu, u nového prototypu a nové verze s odkazem a popisem změny, obsah podle akce je v SVC-09. Selhání odeslání změnu nevrací. | TO-BE (zpráva „Odkaz a popis změny“), DMN | M | Odeslat notifikaci do Slacku |
| FR-19 | Schválení nového prototypu a smazání obchodem přímo v portálu. | TO-BE (schválení mimo portál) | W | Požádat obchod o schválení |
| FR-20 | Automatická triáž požadavku v portálu podle tabulky DMN. | TO-BE (triáž je v dráze zhotovitele), DMN | W | Roztřídit požadavek |
| FR-21 | Zámek proti souběžným změnám jednoho prototypu. | tým (prototyp má vždy jednoho zhotovitele) | W | Nahrát archiv prototypu |

Požadavky s prioritou W se v této verzi nerealizují a nemají akceptační kritéria. FR-17 je obrazovka nad datovým úložištěm Historie nasazení, v modelu k ní nepatří žádná úloha, proto nemá případ užití. Odeslání e-mailu a zprávy do Slacku stačí simulovat.

## 3. Nefunkční požadavky

| ID | Požadavek | Zdroj | Priorita | Úloha TO-BE |
|---|---|---|---|---|
| NFR-01 | Přihlášení přes firemní SSO (OpenID Connect). Aplikace nemá vlastní role, všichni přihlášení mají stejná práva. | Ú4, tým (OpenID Connect, bez rolí) | M | všechny User Tasky |
| NFR-02 | Nasazení prototypu nemění konfiguraci clusteru. Portál nevolá Kubernetes API a jeho servisní účet k němu nemá práva. | Ú4 (hlídací metrika) | M | všechny Service Tasky |
| NFR-03 | Portál zapisuje do svého bucketu v úložišti jen pod klíče `<id prototypu>/v<cislo>/` a obsah archivu nikdy nespouští, soubory jen vrací jako statické. | Ú4 (proč lze vypustit review) | M | Uložit archiv jako novou verzi, Otestovat dostupnost na subdoméně |
| NFR-04 | Nahraný archiv i součet velikostí rozbalených souborů má nejvýš 1 GB. | Ú4, tým (limit i pro rozbalený obsah) | M | Zkontrolovat archiv a subdoménu |
| NFR-05 | Záznamy historie nasazení se jen přidávají. Aplikace nenabízí jejich úpravu ani smazání a smazání prototypu je nemaže. | Ú4 (měření) | M | Zapsat změnu do historie nasazení, datové úložiště Historie nasazení |
| NFR-06 | Všechny verze prototypu zůstávají v úložišti do smazání prototypu, aby šlo kdykoli vrátit kteroukoli z nich. | Ú4 (vratnost jedním krokem) | S | Nastavit vybranou verzi jako aktuální |
| NFR-07 | Portál běží jako jedna služba (kontejner) v clusteru. Doména, přístup k S3, rezervovaná jména, povolené přípony a limity se nastavují proměnnými prostředí bez změny kódu (kap. 5). | Ú4 (portál v clusteru), tým | M | všechny Service Tasky |
| NFR-08 | Uživatelské rozhraní je česky a funguje v aktuálních verzích Chrome a Firefox na počítači. | tým | S | všechny User Tasky |

## 4. Případy užití

Všechny případy užití mají aktéra **Zhotovitel prototypu**, který je přihlášený (FR-01). Kroky portálu odkazují na automatické kroky z kap. 6. Všechny případy užití navíc splňují FR-01, NFR-01 a NFR-08.

### UC-01 Založit nový prototyp

| | |
|---|---|
| Úloha TO-BE | Nahrát archiv prototypu (větev „Nový prototyp nebo nová verze“, nový prototyp) |
| Požadavky | FR-02, FR-03, FR-05 až FR-09, FR-13 až FR-16, FR-18, NFR-04, NFR-05 |
| Předpoklad | Obchod nový prototyp schválil a sdělil zhotoviteli subdoménu (mimo portál). |
| Výsledek | Prototyp verze 1 je dostupný na subdoméně, změna je v historii, obchod dostal notifikaci. |

**Hlavní scénář:**

1. Zhotovitel na seznamu prototypů zvolí „Nový prototyp“.
2. Portál zobrazí formulář: pole subdomény s pevnou doménou, výběr souboru `.zip`, popis změny.
3. Zhotovitel zadá subdoménu, vybere archiv a potvrdí.
4. Portál archiv přijme a zkontroluje archiv i subdoménu (SVC-01).
5. Portál založí prototyp, uloží archiv jako verzi 1 a nastaví ji jako aktuální (SVC-02).
6. Portál otestuje dostupnost (SVC-05).
7. Portál zapíše změnu do historie (SVC-08) a odešle notifikaci (SVC-09).
8. Portál zobrazí výsledek „Nasazeno“ s odkazem na prototyp.

**Alternativní scénáře:**

- **4a. Kontrola neprošla.** Portál vypíše všechny chyby, nic neuloží a ponechá ve formuláři subdoménu a popis. Pokračuje se krokem 3.
- **5a, 6a. Uložení selhalo nebo prototyp není dostupný.** Portál prototyp odstraní a uvolní subdoménu (SVC-06), zapíše neúspěch do historie, pošle autorovi e-mail (SVC-07) a zobrazí chybu. Případ užití končí bez změny.

### UC-02 Nahrát novou verzi prototypu

| | |
|---|---|
| Úloha TO-BE | Nahrát archiv prototypu (větev „Nový prototyp nebo nová verze“, nová verze) |
| Požadavky | FR-02, FR-04, FR-05, FR-07 až FR-10, FR-13 až FR-16, FR-18, NFR-04, NFR-05 |
| Předpoklad | Prototyp existuje. Schválení obchodem není potřeba (DMN). |
| Výsledek | Nová verze je aktuální a dostupná, změna je v historii, obchod dostal notifikaci. |

**Hlavní scénář:**

1. Zhotovitel na seznamu prototypů otevře detail prototypu a zvolí „Nahrát novou verzi“.
2. Portál zobrazí formulář s výběrem souboru `.zip` a popisem změny. Subdoména je jen zobrazená.
3. Zhotovitel vybere archiv a potvrdí.
4. Portál zkontroluje archiv (SVC-01).
5. Portál uloží archiv jako novou verzi a nastaví ji jako aktuální (SVC-02).
6. Portál otestuje dostupnost (SVC-05).
7. Portál zapíše změnu do historie (SVC-08) a odešle notifikaci (SVC-09).
8. Portál zobrazí výsledek „Nasazeno, verze N“ s odkazem.

**Alternativní scénáře:**

- **4a. Kontrola neprošla.** Jako v UC-01.
- **5a, 6a. Uložení selhalo nebo prototyp není dostupný.** Portál vrátí jako aktuální předchozí verzi, odstraní neúspěšnou verzi (SVC-06), zapíše neúspěch, pošle autorovi e-mail (SVC-07) a zobrazí chybu.

### UC-03 Vrátit prototyp na předchozí verzi

| | |
|---|---|
| Úloha TO-BE | Vybrat verzi k obnovení |
| Požadavky | FR-02, FR-10, FR-11, FR-13 až FR-16, FR-18, NFR-05, NFR-06 |
| Předpoklad | Prototyp má alespoň dvě verze. |
| Výsledek | Vybraná verze je aktuální a dostupná, žádná verze nezanikla. |

**Hlavní scénář:**

1. Zhotovitel otevře detail prototypu.
2. Portál zobrazí seznam verzí s vyznačenou aktuální verzí.
3. Zhotovitel u vybrané verze zvolí „Nastavit jako aktuální“.
4. Portál nastaví verzi jako aktuální (SVC-03).
5. Portál otestuje dostupnost (SVC-05).
6. Portál zapíše změnu do historie (SVC-08), odešle notifikaci (SVC-09) a zobrazí výsledek „Aktuální je verze N“.

**Alternativní scénáře:**

- **3a. Vybraná verze už je aktuální.** Portál u ní volbu nenabízí.
- **4a, 5a. Změna aktuální verze selhala nebo prototyp není dostupný.** Portál vrátí jako aktuální původní verzi (SVC-06), zapíše neúspěch, pošle autorovi e-mail (SVC-07) a zobrazí chybu.

### UC-04 Smazat prototyp

| | |
|---|---|
| Úloha TO-BE | Potvrdit smazání prototypu |
| Požadavky | FR-02, FR-10, FR-12, FR-16, FR-18, NFR-05 |
| Předpoklad | Obchod smazání schválil (mimo portál). |
| Výsledek | Prototyp není dostupný, jeho soubory jsou z úložiště odstraněné, subdoména je volná, historie zůstala. |

**Hlavní scénář:**

1. Zhotovitel v detailu prototypu zvolí „Smazat prototyp“.
2. Portál zobrazí dialog „Smazat prototyp `<subdoména>` včetně všech verzí? Subdoména se uvolní.“
3. Zhotovitel smazání potvrdí.
4. Portál smaže prototyp a uvolní subdoménu (SVC-04).
5. Portál zapíše změnu do historie (SVC-08), odešle notifikaci (SVC-09) a zobrazí seznam prototypů.

**Alternativní scénáře:**

- **3a. Zhotovitel smazání zruší.** Nic se nezmění. Model tuto větev nemá, dialog jen chrání před omylem.
- **4a. Mazání v úložišti selhalo.** Portál zapíše neúspěch (SVC-04), zobrazí chybu a prototyp zůstane v seznamu. Zhotovitel smazání zopakuje.

## 5. Datové entity

Uživatele aplikace neukládá, jméno, login a e-mail bere z přihlášení přes SSO.

**Prototyp**

| Atribut | Typ | Povinný | Pravidlo |
|---|---|---|---|
| id | UUID | ano | generuje portál |
| subdomena | text | ano | pravidla S1-S3, unikátní mezi aktivními prototypy |
| stav | výčet | ano | `AKTIVNI`, `SMAZANY` |
| aktualni_verze | odkaz na Verzi | ne | verze, kterou vrací subdoména, vyplněno od uložení první verze |
| posledni_cislo_verze | celé číslo | ano | výchozí 0, zajišťuje, že se čísla verzí neopakují |
| zalozil | text (login) | ano | |
| zalozeno | datum a čas | ano | |
| smazano | datum a čas | ne | vyplněno při smazání |

**Verze**

| Atribut | Typ | Povinný | Pravidlo |
|---|---|---|---|
| id | UUID | ano | |
| prototyp | odkaz na Prototyp | ano | |
| cislo | celé číslo | ano | od 1, v rámci prototypu unikátní |
| cesta_v_ulozisti | text | ano | `<id prototypu>/v<cislo>/` |
| popis_zmeny | text do 500 znaků | ne | posílá se v notifikaci |
| velikost_bajtu, pocet_souboru | celé číslo | ano | součet rozbalených souborů |
| nahral | text (login) | ano | |
| nahrano | datum a čas | ano | |

**Záznam historie**

| Atribut | Typ | Povinný | Pravidlo |
|---|---|---|---|
| id | UUID | ano | |
| cas | datum a čas | ano | |
| uzivatel | text (login) | ano | |
| prototyp | odkaz na Prototyp | ano | |
| subdomena | text | ano | kopie, záznam zůstane čitelný i po smazání prototypu |
| akce | výčet | ano | `NOVY_PROTOTYP`, `NOVA_VERZE`, `NAVRAT_VERZE`, `SMAZANI` |
| cislo_verze | celé číslo | ne | prázdné u smazání |
| vysledek | výčet | ano | `USPECH`, `NEUSPECH` |
| chyba | text | ne | vyplněno u `NEUSPECH` |

**Vztahy:** Prototyp 1 : N Verze, Prototyp 1 : N Záznam historie. Záznam historie se na verzi odkazuje jen číslem, protože neúspěšná verze se maže.

**Úložiště S3:** soubory verze leží pod klíčem `<id prototypu>/v<cislo>/<cesta v archivu>`. Klíč obsahuje id, ne subdoménu, aby po smazání a opětovném použití subdomény nemohlo dojít k záměně.

**Konfigurace** (proměnné prostředí, NFR-07):

| Parametr | Výchozí hodnota |
|---|---|
| Doména prototypů | nastaví správce |
| Adresa portálu | `portal.<doména>` |
| Přihlášení SSO (issuer, client id, secret) | nastaví správce |
| Připojení k databázi | nastaví správce |
| Přístup k S3 (endpoint, bucket, klíče) | nastaví správce |
| Webhook Slacku | nastaví správce |
| SMTP server a adresa odesílatele | nastaví správce |
| Rezervovaná jména subdomén | `www portal api admin mail` |
| Povolené přípony | `html htm css js mjs json map txt xml webmanifest png jpg jpeg gif svg webp avif ico woff woff2 ttf otf mp4 webm mp3 pdf` |
| Maximální velikost archivu i rozbaleného obsahu | 1 GB |

Seznamy se zapisují jako hodnoty oddělené mezerou.

## 6. Automatické kroky a rozhraní (Service Tasky)

Nasazení běží synchronně v rámci jednoho požadavku uživatele. Zapamatovaná předchozí verze je jen v paměti tohoto požadavku. Obrazovka Průběh a výsledek nasazení do dokončení ukazuje „Probíhá nasazení“, pak výsledek.

### SVC-01 Zkontrolovat archiv a subdoménu

**Vstup:** nahraný soubor, u nového prototypu i subdoména. **Výstup:** „v pořádku“, nebo seznam chyb (pravidlo, soubor, hláška). Portál projde všechna pravidla a vrátí všechny chyby najednou. Když neprojde K1, ostatní pravidla archivu se nevyhodnocují, subdoména se zkontroluje. **Chyba:** když nejde číst databáze, kontrola skončí hláškou „Kontrolu nelze dokončit, zkuste to znovu.“, nic se neuloží ani nezapíše. **Rozhraní:** interní, archiv čte z dočasného souboru, obsazenost subdomény z databáze.

| Pravidlo | Podmínka | Hláška při porušení (příklad) |
|---|---|---|
| K1 | soubor je platný archiv ZIP | „Soubor není platný archiv ZIP.“ |
| K2 | archiv i součet rozbalených souborů mají nejvýš 1 GB | „Archiv nebo jeho rozbalený obsah je větší než 1 GB.“ |
| K3 | v kořeni archivu je `index.html` | „V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.“ |
| K4 | všechny soubory mají povolenou příponu (část názvu za poslední tečkou, bez ohledu na velikost písmen). Soubor bez přípony neprojde. Záznamy adresářů se nekontrolují. | „Soubor src/app.ts má nepovolenou příponu. Nahrajte sestavený prototyp.“ |
| K5 | archiv neobsahuje `.env*`, `.git/`, `node_modules/`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`. Vzory se porovnávají s názvem souboru nebo složky v libovolné hloubce cesty. Za zakázanou složku se hlásí jedna chyba. | „Archiv obsahuje zakázaný soubor .env.“ |
| K6 | žádný segment cesty není `..`, cesta nezačíná `/` a není symbolický odkaz | „Neplatná cesta ../index.html.“ |
| S1 | subdoména má 1-63 znaků, jen `a-z`, `0-9` a `-`, nezačíná ani nekončí pomlčkou | „Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.“ |
| S2 | subdoména není rezervovaná ani shodná s adresou portálu | „Subdoména www je rezervovaná.“ |
| S3 | subdoménu nepoužívá jiný aktivní prototyp | „Subdoména je obsazená.“ |

### SVC-02 Uložit archiv jako novou verzi

**Vstup:** zkontrolovaný archiv, prototyp (u nového se v tomto kroku založí se stavem `AKTIVNI`). **Činnost:** zvýší `posledni_cislo_verze`, rozbalí soubory do úložiště pod `<id>/v<cislo>/` s typem obsahu podle přípony, založí Verzi, zapamatuje si dosavadní aktuální verzi pro SVC-06 a novou verzi nastaví jako aktuální. **Rozhraní:** S3 API (zápis objektů), databáze. **Chyba:** v modelu z uložení vede tok jen na test dostupnosti, proto se selhání zápisu bere jako neúspěšný test: SVC-05 se nevolá, výsledek je „nedostupný“ s popisem chyby zápisu a následuje SVC-06 a SVC-07.

### SVC-03 Nastavit vybranou verzi jako aktuální

**Vstup:** prototyp a číslo verze. **Činnost:** zapamatuje si dosavadní aktuální verzi a změní `aktualni_verze`. Soubory se nekopírují. V modelu úloha zapisuje do úložiště prototypů, v aplikaci tomu odpovídá změna ukazatele aktuální verze v databázi. **Rozhraní:** databáze. **Chyba:** stejně jako u SVC-02 se selhání bere jako neúspěšný test: SVC-05 se nevolá a následuje SVC-06 (aktuální zůstane původní verze) a SVC-07.

### SVC-04 Smazat prototyp a uvolnit subdoménu

**Vstup:** prototyp. **Činnost:** odstraní z úložiště všechny objekty s prefixem `<id>/`, nastaví stav `SMAZANY` a čas smazání, tím se subdoména uvolní. Verze a záznamy historie v databázi zůstanou. **Rozhraní:** S3 API (mazání objektů), databáze. **Chyba:** když mazání v úložišti selže, prototyp zůstane `AKTIVNI`, portál zapíše `SMAZANI` s výsledkem `NEUSPECH` a zobrazí chybu, zhotovitel smazání zopakuje. Model chybovou větev smazání nemá, portál ji přidává, aby částečně smazaný prototyp nezůstal bez záznamu.

### SVC-05 Otestovat dostupnost na subdoméně

**Vstup:** subdoména, aktuální verze. **Činnost:** pošle `GET https://<subdoména>.<doména>/` přes veřejnou adresu, tedy stejnou cestou jako návštěvník. Test projde, když odpověď má stav 200 a tělo je shodné s `index.html` aktuální verze. **Výstup:** dostupný, nebo nedostupný s popisem chyby. **Rozhraní:** HTTPS klient. **Chyba:** chyba spojení znamená výsledek nedostupný.

### SVC-06 Obnovit předchozí stav a zapsat chybu do historie

**Vstup:** akce, prototyp, zapamatovaná předchozí verze, popis chyby. **Činnost podle akce:**

| Akce | Obnovení |
|---|---|
| Nový prototyp | odstraní soubory i záznam verze 1, vyprázdní `aktualni_verze`, prototyp nastaví jako `SMAZANY` s časem `smazano`, subdoména je volná |
| Nová verze | aktuální je opět předchozí verze, soubory a záznam neúspěšné verze se odstraní |
| Návrat na verzi | aktuální je opět původní verze |

Z úložiště maže jen objekty, které SVC-02 opravdu zapsal. U smazání se nevolá, smazání se v modelu netestuje.

Nakonec zapíše Záznam historie s výsledkem `NEUSPECH` a popisem chyby. **Rozhraní:** S3 API, databáze. V modelu má úloha asociaci jen na Historii nasazení, obnovení ale musí odstranit soubory neúspěšné verze, proto pracuje i s úložištěm. **Chyba:** když obnovení selže, chyba se zaloguje i zapíše do záznamu historie, uživatel ji vidí a e-mail (SVC-07) se pošle i tak. Stav opraví správce.

### SVC-07 Poslat e-mail o chybě autorovi změny

**Vstup:** e-mail autora změny (z přihlášení), subdoména, akce, číslo verze, popis chyby. **Činnost:** pošle autorovi e-mail o neúspěšném nasazení. **Rozhraní:** SMTP server firmy, adresa v konfiguraci. **Chyba:** odeslání se zaloguje a výsledek nemění.

### SVC-08 Zapsat změnu do historie nasazení

**Vstup:** uživatel, prototyp, akce, číslo verze. **Činnost:** přidá Záznam historie s výsledkem `USPECH`. **Rozhraní:** databáze, jen vkládání (NFR-05). **Chyba:** změna zůstane provedená, chyba se zaloguje a uživatel vidí upozornění, že záznam v historii chybí. Notifikace (SVC-09) se odešle i tak.

### SVC-09 Odeslat notifikaci do Slacku

**Rozhraní:** `Notifikace.odeslat(zprava)`, kde zpráva obsahuje akci a podle ní:

| Akce | Obsah zprávy |
|---|---|
| Nový prototyp, nová verze | odkaz, číslo verze, autor, popis změny |
| Návrat na verzi | odkaz, číslo vybrané verze a její popis, autor |
| Smazání | subdoména, autor |

U smazání prototyp už neexistuje, proto zpráva místo odkazu nese subdoménu a popis změny nemá. Volá se jen po úspěšné změně. Zprávu odešle přes příchozí webhook Slacku, jehož adresa je v konfiguraci. Chyba odeslání se zaloguje a výsledek změny neovlivní.

### Obsluha prototypů (není úloha procesu)

Požadavek na `<subdoména>.<doména>` portál přiřadí aktivnímu prototypu podle hlavičky Host, cestu doplní na `<id>/v<aktuální číslo>/<cesta>` a vrátí objekt z úložiště (FR-09). Na tom závisí test dostupnosti. Požadavky na adresu portálu obslouží portál sám, ostatní hosty pod doménou obslouží jako prototypy.

## 7. Obrazovky (vstup pro prototyp v Ú6)

| Obrazovka | Obsah | Případy užití |
|---|---|---|
| Seznam prototypů | tabulka prototypů (FR-02), tlačítko „Nový prototyp“ | UC-01 až UC-04 |
| Nový prototyp, Nová verze | pole subdomény s pevnou doménou (jen u nového prototypu), soubor `.zip`, popis změny, chyby kontroly | UC-01, UC-02 |
| Detail prototypu | odkaz, seznam verzí s akcí „Nastavit jako aktuální“, „Nahrát novou verzi“, „Smazat prototyp“, historie prototypu | UC-02 až UC-04 |
| Průběh a výsledek nasazení | „Probíhá nasazení“, pak výsledek s odkazem, nebo chyba z uložení či testu dostupnosti | UC-01 až UC-03 |
| Historie nasazení | záznamy s filtrem a souhrnem za období (FR-17) | správce |

## 8. Akceptační kritéria

Kde AK čeká e-mail nebo zprávu ve Slacku, stačí při simulovaném odeslání odpovídající záznam v logu.

| ID | Ověřuje | Výchozí stav a akce | Očekávaný výsledek |
|---|---|---|---|
| AK-01 | FR-01, NFR-01 | Nepřihlášený uživatel otevře portál. | Je přesměrován na firemní přihlášení, po přihlášení vidí seznam prototypů. |
| AK-02 | UC-01, FR-03, FR-08, FR-09, FR-13, FR-16 | Zhotovitel založí prototyp se subdoménou `demo-klient` a platným archivem s `index.html` v kořeni. | Portál zobrazí „Nasazeno“, `https://demo-klient.<doména>/` vrací nahraný `index.html`, v historii je `NOVY_PROTOTYP`, verze 1, `USPECH`. |
| AK-03 | FR-06 (S1), FR-07 | Subdoména `Demo_Klient`. | Chyba S1, nevznikne prototyp, objekt v úložišti ani záznam v historii. Formulář má dál vyplněnou subdoménu a popis. |
| AK-04 | FR-06 (S2) | Subdoména `www`. | Chyba S2, nic se neuloží. |
| AK-05 | FR-06 (S3) | Subdoména aktivního prototypu `demo-klient`. | Chyba S3, nic se neuloží. |
| AK-06 | FR-05 (K3) | Archiv obsahuje jen `projekt/index.html`. | Chyba K3 s radou zabalit obsah složky. |
| AK-07 | FR-05 (K4, K5), FR-07 | Jinak platný archiv navíc obsahuje `.env` a `node_modules/x.js`. | Portál vypíše najednou K5 u `.env`, K5 u složky `node_modules/` a K4 u `.env`, nic neuloží. |
| AK-08 | FR-05 (K4) | Jinak platný archiv navíc obsahuje `src/app.ts`. | Jen chyba K4 se jménem souboru. |
| AK-09 | FR-05 (K2), NFR-04 | a) Archiv má 1,2 GB. b) Archiv má 50 MB a rozbalený obsah 1,5 GB. | V obou případech chyba K2, nic se neuloží. |
| AK-10 | FR-05 (K6) | Jinak platný archiv navíc obsahuje cestu `../index.html`. | Jen chyba K6, v úložišti nevznikne žádný objekt. |
| AK-11 | UC-02, FR-04, FR-08 | Prototyp má verze 1 a 2 (`posledni_cislo_verze` je 2), aktuální je 2, zhotovitel nahraje nový archiv. | Formulář nemá pole subdomény, aktuální je verze 3, subdoména je stejná, subdoména vrací nový obsah. |
| AK-12 | FR-08, FR-13 až FR-15, SVC-06 | Při nahrání verze 3 test dostupnosti selže (simulace: obsluha prototypů vrací 500). | Aktuální zůstává verze 2, verze 3 neexistuje, v historii je `NEUSPECH` s popisem, uživatel vidí chybu a dostane e-mail, do Slacku nic nepřijde. Další nahraná verze dostane číslo 4. |
| AK-13 | FR-14 až FR-16, SVC-06 | Test dostupnosti selže při zakládání `demo-novy` (simulace: obsluha prototypů vrací 500). | Prototyp není v seznamu, v historii je `NOVY_PROTOTYP`, `NEUSPECH`, uživatel vidí chybu a dostane e-mail, subdoménu `demo-novy` lze ihned použít znovu. |
| AK-14 | UC-03 (včetně 3a), FR-11, FR-16, FR-18, NFR-06 | Aktuální je verze 3, zhotovitel nastaví verzi 1. | Subdoména vrací obsah verze 1, verze 3 je dál v seznamu, nová verze nevznikla, v historii je `NAVRAT_VERZE`, verze 1. U verze 1 se volba „Nastavit jako aktuální“ nenabízí, soubory všech verzí zůstaly v úložišti. Do Slacku přijde zpráva s odkazem, verzí 1, jejím popisem a autorem. |
| AK-15 | UC-04, FR-12, FR-16, FR-18, NFR-05 | Zhotovitel smaže `demo-klient` a potvrdí. | Subdoména vrací 404, v úložišti nejsou objekty prototypu, záznamy historie zůstaly a přibyl `SMAZANI`, `USPECH`, nový prototyp `demo-klient` lze založit. Do Slacku přijde zpráva se subdoménou a autorem. Obrazovka historie nenabízí úpravu ani smazání záznamu. |
| AK-16 | UC-04 (3a) | Zhotovitel v dialogu smazání zvolí „Zrušit“. | Prototyp i soubory zůstanou, v historii nic nepřibude. |
| AK-17 | FR-18 | Úspěšná nová verze s popisem „Úprava formuláře“. | Do kanálu ve Slacku přijde zpráva s odkazem, číslem verze, autorem a popisem. Když odeslání selže, změna přesto skončí `USPECH`. |
| AK-18 | FR-17 | V listopadu proběhly 3 změny `demo-klient` (1 neúspěšná) a 1 úspěšná změna `demo-b`. | Filtr na listopad ukáže 4 záznamy a souhrn 4 změny, 1 neúspěšná. Filtr na listopad a `demo-klient` ukáže 3 záznamy a souhrn 3 změny, 1 neúspěšná. |
| AK-19 | FR-09 | Aktuální verze `demo-klient` obsahuje `styles.css` a `docs/index.html`. Anonymní návštěvník otevře `https://demo-klient.<doména>/styles.css`, `/docs/`, `/neexistuje.css` a `https://a.demo-klient.<doména>/`. | `styles.css` dostane bez přihlášení, `/docs/` vrátí `docs/index.html`, `/neexistuje.css` a víceúrovňový host vrátí 404. |
| AK-20 | FR-02 | Existuje aktivní `demo-klient` (aktuální verze 2, nahrál `jnovak` 1. 11.) a smazaný `demo-stary`. | Seznam ukáže jen `demo-klient` jako odkaz, verzi 2, `jnovak` a 1. 11., `demo-stary` v něm není. |
| AK-21 | FR-10 | Prototyp má verze 1 až 3, aktuální je 2, v historii má 4 záznamy. | Detail ukáže 3 verze s číslem, autorem, časem a popisem, verze 2 je označená jako aktuální, pod nimi 4 záznamy historie. |
| AK-22 | UC-03 (5a), FR-13 až FR-15 | Aktuální je verze 3, zhotovitel nastaví verzi 1 a test dostupnosti selže (obsluha vrací 500). | Aktuální zůstává verze 3, žádná verze nezanikla, v historii je `NAVRAT_VERZE`, `NEUSPECH`, uživatel vidí chybu a dostane e-mail. |
| AK-23 | NFR-07 | Správce přidá do rezervovaných jmen `test` a portál restartuje. | Subdoménu `test` portál odmítne chybou S2, kód se neměnil. |
| AK-24 | NFR-08 | Zhotovitel projde UC-01 v aktuálním Chrome a Firefoxu. | Všechny texty jsou česky a scénář proběhne v obou prohlížečích stejně. |
| AK-25 | NFR-02 | Za servisní účet portálu se ověří práva (`kubectl auth can-i --list`) a pak proběhne AK-02. | Účet nemá práva ke Kubernetes API a AK-02 přesto projde. |
| AK-26 | UC-04 (4a), FR-16, SVC-04 | Zhotovitel smaže `demo-klient`, úložiště mazání odmítne (simulace: přístup k S3 jen pro čtení). | Prototyp zůstane v seznamu, v historii je `SMAZANI`, `NEUSPECH`, uživatel vidí chybu, do Slacku nic nepřijde. Po obnovení přístupu opakované smazání projde. |
| AK-27 | FR-14, FR-15, SVC-02, SVC-06 | Při nahrání nové verze úložiště zápis odmítne (simulace: přístup k S3 jen pro čtení). | Aktuální zůstává předchozí verze, v historii je `NOVA_VERZE`, `NEUSPECH` s popisem chyby zápisu, uživatel vidí chybu a dostane e-mail. |
| AK-28 | NFR-03 | Zhotovitel nahraje platný archiv s `index.html`, `app.js` a `data.json`. | Nové objekty v úložišti jsou jen pod `<id>/v<cislo>/`, `/app.js` a `/data.json` vrací obsah souborů beze změny s typem obsahu podle přípony. |
| AK-29 | FR-05 (K1), FR-06 | Soubor `archiv.zip` je ve skutečnosti RAR, subdoména `Demo_Klient`. | Najednou chyba K1 a S1, ostatní pravidla archivu se nevyhodnotí, nic se neuloží. |
| AK-30 | FR-03, FR-04 | Zhotovitel zadá popis změny o 501 znacích. | Formulář delší popis nepřijme. |

## 9. Trasovatelnost

| Úloha TO-BE | Typ | Požadavky | Případ užití / automatický krok | Akceptační kritéria |
|---|---|---|---|---|
| Roztřídit požadavek | Business Rule Task | FR-20 (W) | mimo aplikaci, v portálu volba akce | - |
| Požádat obchod o schválení | Send Task | FR-19 (W) | mimo aplikaci | - |
| Nahrát archiv prototypu | User Task | FR-02 až FR-04, FR-10, FR-21 (W) | UC-01, UC-02 | AK-02, AK-11, AK-20, AK-21, AK-30 |
| Vybrat verzi k obnovení | User Task | FR-02, FR-10 | UC-03 | AK-14, AK-20 až AK-22 |
| Potvrdit smazání prototypu | User Task | FR-02, FR-10, FR-12 | UC-04 | AK-15, AK-16, AK-20, AK-21, AK-26 |
| Zkontrolovat archiv a subdoménu | Service Task | FR-05 až FR-07, NFR-04 | SVC-01 | AK-03 až AK-10, AK-29 |
| Uložit archiv jako novou verzi | Service Task | FR-08, NFR-03 | SVC-02 | AK-02, AK-11, AK-12, AK-27, AK-28 |
| Nastavit vybranou verzi jako aktuální | Service Task | FR-11, NFR-06 | SVC-03 | AK-14 |
| Smazat prototyp a uvolnit subdoménu | Service Task | FR-12, FR-16 | SVC-04 | AK-15, AK-26 |
| Otestovat dostupnost na subdoméně | Service Task | FR-09, FR-13, NFR-03 | SVC-05 | AK-02, AK-12, AK-19, AK-22, AK-28 |
| Obnovit předchozí stav a zapsat chybu do historie | Service Task | FR-14, FR-16 | SVC-06 | AK-12, AK-13, AK-22, AK-27 |
| Poslat e-mail o chybě autorovi změny | Send Task | FR-15 | SVC-07 | AK-12, AK-13, AK-22, AK-27 |
| Zapsat změnu do historie nasazení | Service Task | FR-16, NFR-05 | SVC-08 | AK-02, AK-14, AK-15 |
| Odeslat notifikaci do Slacku | Send Task | FR-18 | SVC-09 | AK-14, AK-15, AK-17 |
| Archiv prototypu (.zip) (datový objekt) | - | FR-03 až FR-05, NFR-04 | UC-01, UC-02, SVC-01 | AK-02, AK-06 až AK-11, AK-29, AK-30 |
| Úložiště prototypů (S3) (datové úložiště) | - | FR-08, FR-11, FR-12, NFR-03, NFR-06 | SVC-02 až SVC-04, SVC-06, obsluha prototypů | AK-02, AK-11, AK-12, AK-14, AK-15, AK-26 až AK-28 |
| Historie nasazení (datové úložiště) | - | FR-16, FR-17, NFR-05 | SVC-06, SVC-08, obrazovka Historie nasazení | AK-02, AK-12, AK-13, AK-15, AK-18, AK-26, AK-27 |
| všechny User Tasky | - | FR-01, NFR-01, NFR-08 | UC-01 až UC-04 | AK-01, AK-24 |
| všechny Service Tasky | - | NFR-02, NFR-07 | SVC-01 až SVC-09 | AK-23, AK-25 |

Řádek úlohy, kterou sdílí více případů užití, uvádí sjednocení jejich požadavků. Řádky datových prvků jsou přehledové: v katalogu se požadavky vážou na úlohy, které s daty pracují. Automatické kroky volané ze scénáře UC jsou v řádcích Service Tasků.

**Brány, události a zprávy modelu**

| Typ | Prvek TO-BE | Kde v zadání |
|---|---|---|
| začátek | Požadavek na změnu prototypu vznikl | předpoklad všech UC |
| brány | Schválení obchodem potřeba?, Schváleno? | mimo aplikaci (FR-19, FR-20 jako W) |
| události | Rozhodnutí obchodu přijato, konec Požadavek zamítnut | mimo aplikaci |
| zprávy | Žádost o schválení, Rozhodnutí a subdoména | mimo aplikaci, subdoménu zadá zhotovitel v UC-01 |
| brána | Typ požadavku? | volba akce v portálu: větev „Nový prototyp nebo nová verze“ = UC-01, UC-02, „Návrat na předchozí verzi“ = UC-03, „Smazání prototypu“ = UC-04 |
| brána | Kontroly prošly? | alternativa 4a v UC-01 a UC-02 (FR-07) |
| brána | Prototyp dostupný? | alternativy 5a, 6a v UC-01 a UC-02 a 4a, 5a v UC-03 (FR-14, FR-15) |
| konec | Změna neprovedena, platí předchozí stav | konec těchto alternativ (FR-14) |
| konec | Změna provedena, obchod informován | výsledek UC |
| zpráva | Odkaz a popis změny | FR-18, SVC-09 |
