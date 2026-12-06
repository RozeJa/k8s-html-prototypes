# B03 Kontrola archivu a subdomény (SVC-01)

**Zadání:** FR-05, FR-06, FR-07, NFR-04, SVC-01 (pravidla K1-K6, S1-S3), AK-03 až AK-10, AK-23, AK-29
**Závisí na:** B01

## Cíl

Služba, která pro soubor na disku (a u nového prototypu subdoménu) vrátí všechny porušené pravidla
najednou. Endpointy nahrání ji použijí v B07.

## Rozsah

- `ArchiveChecker.check(path)` nad `yauzl` (bez rozbalování na disk), `SubdomainChecker.check(subdomain)`.
- K1 platný ZIP (i RAR přejmenovaný na .zip). Když K1 neprojde, další pravidla archivu se nevyhodnotí,
  subdoména ano.
- K2 velikost souboru a součet deklarovaných rozbalených velikostí proti `MAX_ARCHIVE_BYTES`.
- K3 `index.html` v kořeni.
- K4 přípona z `ALLOWED_EXTENSIONS` (část za poslední tečkou, bez ohledu na velikost písmen),
  soubor bez přípony neprojde, adresáře se nekontrolují.
- K5 `.env*`, `.git/`, `node_modules/`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` v libovolné
  hloubce, za zakázanou složku jedna chyba.
- K6 segment `..`, cesta začínající `/`, symbolický odkaz (unixová práva v external attributes).
- S1 formát, S2 rezervovaná jména z `RESERVED_SUBDOMAINS` a label portálu z `PORTAL_HOST`,
  S3 obsazenost aktivním prototypem.
- Chyba ve tvaru `CheckError` z `docs/api.md`, hlášky česky podle příkladů v SVC-01.
- Nedostupná DB při S3 -> výjimka mapovaná na `503 "Kontrolu nelze dokončit, zkuste to znovu."`.

## Mimo rozsah

Upload přes HTTP a limit multeru (B07), skutečný počet rozbalených bajtů při zápisu (B07).

## Akceptační kritéria ticketu

AK-03, 04, 05, 06, 07 (přesně tři chyby: K5 `.env`, K5 `node_modules/`, K4 `.env`), 08, 09 a+b
(s malým limitem z konfigurace), 10, 23 (rezervované jméno z konfigurace), 29 na úrovni služby.

## Testy (píšou se první)

Testy služby se skutečnými ZIP soubory vytvořenými v testu a skutečnou DB pro S3. Symbolický odkaz
a cesty `..` a `/` vyrobit ručně sestaveným ZIPem (běžné knihovny je nezapíšou).

## Pasti a poznámky

- Velikost písmen u `index.html` a zpětná lomítka v cestách ze ZIPů z Windows: zadání neříká,
  rozhodnout a zapsat do `decisions-log.md`.
- Pořadí chyb deterministické.

## Review

- Kolo 1: VRACENO (OOM při milionech položek, řídicí znaky, duplicity, lokální hlavičky, mezery v testech).
- Kolo 2: VRACENO (kvadratický Set u jmen nad 16 383 znaků, U+FFFE/U+FFFF).
- Kolo 3: VRACENO, ticket se podle procesu pouští s připomínkami. Nevyřešené nálezy převzal B07:
  1. [BLOKUJICI] Počet chyb ani velikost odpovědi 422 nemají mez: 41,5 MB ZIP s 19 999 jmény
     s řídicími znaky dá 69 996 chyb, `JSON.stringify` spadne a proces má 1,4 GB RSS.
  2. Extra pole 0x7075 opakované v jedné položce: 62 MB ZIP v rozpočtu zabere 38 s CPU.
  3. Lokální Garage (LMDB) má mez klíče 511 B: klíč 472-479 B nejde smazat, od 480 B selže PUT.
     Mez cesty 1000 B je tedy příliš vysoko.
  4. Mezery v testech u hranice rozpočtu adresáře a zkrácení cesty (surogátní pár).
  5. Interní `readEntryCursor` yauzl bez runtime kontroly typu.
  6. Velký komentář položky vyčerpá rozpočet adresáře se zavádějící hláškou.
