# Nasazování aplikačních prototypů na cluster Kubernetes - model TO-BE


## 1. Cílový stav v kostce

Prototypy se nasazují přes **webový portál** běžící na clusteru. Zhotovitel v portálu nahraje archiv `.zip` se soubory prototypu, u nového prototypu zadá i subdoménu. Portál archiv i subdoménu zkontroluje, uloží archiv jako novou verzi do úložiště (S3), ověří dostupnost prototypu na subdoméně, zapíše změnu do historie a pošle obchodnímu oddělení notifikaci s odkazem do Slacku. Portál umí také vrátit předchozí verzi a prototyp smazat a zobrazuje seznam prototypů s jejich subdoménami.

Klíčová změna je technická: **jednou** se nastaví wildcard pro subdomény prototypů (záznam v DNS, jeden certifikát a jedno směrování na portál) a portál podle subdomény v požadavku vrací obsah stejnojmenného prototypu z úložiště. Nasazení prototypu proto konfiguraci clusteru vůbec nemění. Pull request, automatické kontroly konfigurace, review, sloučení a ruční spuštění nasazení z běžného průchodu mizí.

![Model TO-BE](T4-to-be.png)

## 2. Jak TO-BE odstraňuje kořenové příčiny z analýzy AS-IS

| Kořenová příčina (Ú3) | Jak ji TO-BE odstraňuje |
|---|---|
| **Obsah prototypu je vložený v konfiguraci clusteru**, nemá vlastní kanál a podléhá pravidlům pro infrastrukturu | Obsah má vlastní kanál: portál a úložiště. Konfigurace clusteru obsah neobsahuje a nasazení ji nemění. Pravidla pro infrastrukturu (pull request s review) se uplatní jen tam, kde se infrastruktura opravdu mění, tedy u změn portálu a směrování. |
| **Prototypy nejsou standardizované** jako jeden typ služby, konfigurace se kopíruje a ručně přepisuje | Všechny prototypy jsou jeden typ služby (statické HTML) s jediným parametrem, subdoménou. Neexistuje konfigurace pro jednotlivé prototypy, není tedy co kopírovat ani přepisovat. |
| **Proces nemá vlastníka ani měření** | Vlastníkem je správce infrastruktury: spravuje portál a pravidla kontrol a jednou měsíčně vyhodnotí metriky. Portál zapisuje každou změnu (kdo, kdy, verze, výsledek) do historie nasazení, takže chybovost a počty nasazení jsou poprvé vidět. |

Dopad na problémová místa a obezličky z AS-IS:

- **Celý cyklus pull requestu i pro drobnou úpravu** - zmizel. Úprava je nahrání archivu a automatické kroky portálu.
- **Kopírování konfigurace místo šablony** - zmizelo spolu s konfigurací prototypů. Ruční přepis názvu na 6-8 místech nahrazuje jedno pole se subdoménou.
- **Duplicitní a neúčinné review** - zmizelo. Pravidla, která hlídal kontrolor mechanicky (mění jen daný prototyp, žádnou službu neruší), jsou splněná už z principu: portál zapisuje jen do složky daného prototypu v úložišti.
- **Neformální předání přes chat** - odpadá, zhotovitel nasazuje sám.
- **Čekání na certifikát odhadem** - odpadá, wildcard certifikát pro subdomény prototypů už existuje a obnovuje se automaticky. Dostupnost ověřuje portál.

## 3. Optimalizační zásahy

**Eliminace.** Z AS-IS vypadly úlohy předání správci, kopie konfigurace, nastavení subdomény a směrování, vložení souborů do repozitáře, založení a sloučení pull requestu, čtyři kroky review, oprava konfigurace, ruční spuštění nasazení a ruční ověření dostupnosti. Ze tří rolí (zhotovitel, správce, kontrolor) zůstala v běžném průchodu jedna.

**Automatizace.** Kontrolu archivu (platný zip s `index.html`, jen statické soubory, bez `.env`, `.git`, klíčů a `node_modules`, nejvýš 1 GB) a u nového prototypu i subdomény (formát, volná, není rezervovaná), uložení verze, test dostupnosti, zápis do historie a notifikaci obchodu provádí portál. Chyba se ukáže hned při nahrání s konkrétní hláškou, ne až na clusteru. Když test dostupnosti selže, portál sám obnoví předchozí stav a pošle e-mail tomu, kdo změnu nahrál.

**Triáž.** Požadavky se dělí podle rozhodovací tabulky „Triáž požadavku“ (DMN, hit policy UNIQUE):

| Typ požadavku | Schválení obchodem předem | Notifikace do Slacku |
|---|---|---|
| Nový prototyp | ano | ano |
| Nová verze | ne | ano |
| Návrat na předchozí verzi | ne | ano |
| Smazání prototypu | ano | ano |

Obchod dál rozhoduje o novém prototypu a určuje jeho subdoménu, smazání schvaluje proto, že prototyp může být ještě rozjednaný s klientem. Úpravy, které v praxi tvoří většinu průchodů, už na schválení nečekají, obchod se o nich jen dozví.

**Prevence chyb.** U nového prototypu se zadává jen subdoména, doména je pevně daná. Chybná doména, na kterou by nefungovalo směrování, tak vůbec nevznikne. Nová verze se nahrává k vybranému prototypu a subdoména se nemění.

**Paralelizace.** Zvažovali jsme ji a do modelu nezařadili. Čekání v AS-IS vznikalo předáváním mezi lidmi a to eliminace odstranila. Zbylé kroky jsou automatické a na sebe navazují (uložit lze až zkontrolovaný archiv, testovat až uloženou verzi), takže není co překrývat.

**Proč lze vypustit review.** Review chránilo cluster před chybnou změnou infrastruktury. V TO-BE nasazení prototypu infrastrukturu nemění. Portál smí jen zapisovat statické soubory do úložiště a obsah hlídají automatické kontroly. Přístup do portálu je přes firemní účet a každá změna je dohledatelná v historii a vratná jedním krokem. Změny samotného portálu, kontrol a směrování jdou dál přes pull request s review.

## 4. Popis modelu

- **Bazén „Obchodní oddělení (objednavatel)“** zůstává sbalený jako v AS-IS. Proces s ním komunikuje třemi zprávami: žádost o schválení, rozhodnutí se subdoménou a notifikace s odkazem.
- **Bazén „Nasazení prototypu přes portál (TO-BE)“** má dvě dráhy. **Zhotovitel prototypu** provádí ruční kroky, **Portál prototypů** kroky automatické. Správce infrastruktury v běžném průchodu není, proces vlastní a spravuje portál.
- **Data:** archiv prototypu (datový objekt), úložiště prototypů a historie nasazení (datová úložiště).
- **Úloha „Roztřídit požadavek“** je typu business rule a odkazuje na rozhodovací tabulku.

| Brána | Podmínka | Pokračování |
|---|---|---|
| Schválení obchodem potřeba? | Ano (nový prototyp, smazání) | žádost obchodu a čekání na rozhodnutí |
| Schváleno? | Ne | konec „Požadavek zamítnut“ |
| Typ požadavku? | Nový prototyp nebo nová verze | nahrání archivu, kontroly, uložení verze |
| Typ požadavku? | Návrat na předchozí verzi | výběr verze, portál ji nastaví jako aktuální |
| Typ požadavku? | Smazání prototypu | potvrzení, portál smaže prototyp a uvolní subdoménu |
| Kontroly prošly? | Ne | portál vypíše chyby, zhotovitel nahraje archiv znovu |
| Prototyp dostupný? | Ne | portál obnoví předchozí stav a pošle autorovi změny e-mail o chybě, konec „Změna neprovedena, platí předchozí stav“ |

## 5. Srovnání metrik AS-IS a TO-BE

Hodnoty AS-IS jsou z analýzy (Ú3), hodnoty TO-BE z modelu. Dvojice čísel znamená úprava / nový prototyp.

| Metrika | AS-IS | TO-BE | Cíl z Ú3 |
|---|---|---|---|
| Kroků v modelu | 16 / 18 | 7 / 8 | - |
| z toho ručních | 12 / 14 | 2 / 3 | 3 |
| Lidí potřebných k nasazení | 3 | 1 | 1 |
| Předání mezi drahami | 6 | 1 | - |
| Míst, kde se čeká na jiného člověka | 3 | 0 / 1 (schválení obchodem) | 0 |
| Kroků přidávajících hodnotu (VA) | 1 / 2 | 1 / 1 (soubory i subdoména v jednom kroku) | - |
| Nutných kroků bez přidané hodnoty (BVA) | 7 / 7 | 6 / 7, všechny kromě triáže a žádosti o schválení automatické | - |
| **Kroků, které jsou plýtvání (NVA)** | **8 / 9** | **0** | 0 (upravený cíl) |
| Ručně přepisovaných míst v konfiguraci | 6-8 | 0 | 0 |
| Vrácení kvůli chybné konfiguraci | 1 z 5 nových prototypů | 0 (konfigurace prototypu neexistuje) | 0 |
| Neúspěšná nasazení | 1 z 20, chyba se projeví až na clusteru | chyby archivu zachytí kontrola při nahrání, při nedostupnosti portál obnoví předchozí stav | pod 1 ze 100 |
| Oprava po chybě nasazení | nový pull request, celý cyklus znovu | jedno nové nahrání nebo návrat verze | - |
| Sledování procesu | neměří se | historie nasazení v portálu | - |
| **Hlídací metrika:** dopad na jiné služby clusteru | 0 (hlídá review) | 0 (nasazení cluster nemění) | 0 |

**Klasifikace kroků.** Kroky dělíme na přidávající hodnotu pro zákazníka (VA), nutné bez přidané hodnoty (BVA: kontroly, schválení, evidence) a plýtvání (NVA: předávání, ruční mechanika, duplicitní kontrola). Rozdělení pro úpravu prototypu:

| | AS-IS | TO-BE |
|---|---|---|
| VA | vložit soubory prototypu do repozitáře | nahrát archiv prototypu |
| BVA | požádat o schválení, tři kontroly v CI (formát, platnost, plán změn), aplikovat konfiguraci na cluster, ověřit dostupnost, předat odkaz | roztřídit požadavek, zkontrolovat archiv a subdoménu, uložit verzi, otestovat dostupnost, zapsat do historie, odeslat notifikaci |
| NVA | předat prototyp správci, založit pull request, čtyři kroky review, sloučit pull request, spustit nasazení ručně | - |

U nového prototypu přibývá v AS-IS nastavení subdomény a směrování (VA) a kopie konfigurace (NVA), v TO-BE žádost o schválení (BVA). Subdoménu v TO-BE zadává zhotovitel při nahrání archivu, takže to zůstává jeden krok. Review řadíme do NVA v souladu s analýzou, která ho vyhodnotila jako duplicitní a neúčinné: u úpravy kontroluje HTML, ne infrastrukturu.

**Realističnost přínosů.** Cíl z analýzy „podíl kroků přidávajících hodnotu nad 50 %“ jsme nahradili cílem „0 kroků NVA“. Podíl VA ze všech kroků se automatizací nezlepší, protože každá automatická kontrola, která nahradí review, je další krok. Přínos TO-BE je v tom, že plýtvání (8 kroků u úpravy) zmizelo celé a nutné kontroly místo lidí provádí portál. Nutných kroků je skoro stejně (7 a 6), kontrola tedy neubyla, jen se zautomatizovala. Chybovost AS-IS je odhad týmu. Po zavedení ji poprvé změříme z historie nasazení. Kvalitu obsahu prototypu (chyby v HTML a JavaScriptu) nekontroluje TO-BE ani AS-IS, zůstává na zhotoviteli.

## 6. Plán řízení změny

| Krok | Kdo | Výstup a kritérium |
|---|---|---|
| 1. Připravit platformu: wildcard pro subdomény prototypů, úložiště a portál s přihlášením firemním účtem. Jde o změnu infrastruktury, proto přes pull request s review. | správce infrastruktury | portál běží a funguje na testovací subdoméně |
| 2. Pilot na jednom novém prototypu. Starý proces běží souběžně jako záloha. | zhotovitel, obchodní oddělení, správce | nasazení proběhne bez správce, test dostupnosti projde, notifikace dorazí do Slacku |
| 3. Vyhodnotit pilot a rozhodnout o přechodu. | správce jako vlastník procesu | přechod, nebo úprava pravidel kontrol |
| 4. Migrovat stávající prototypy: nahrát je přes portál do úložiště a ověřit dostupnost. Potom jeden závěrečný pull request s review odstraní jejich konfiguraci z repozitáře clusteru. | správce, zhotovitelé | všechny prototypy běží z úložiště, repozitář konfigurace neobsahuje žádný obsah prototypů |

Riziko přechodu je nízké. Do závěrečného pull requestu běží stará konfigurace dál a po něm zůstává v historii repozitáře, takže prototyp jde kdykoli vrátit k původnímu postupu.
