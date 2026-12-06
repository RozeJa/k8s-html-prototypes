# Deník rozhodnutí

Co subagent nebo hlavní agent rozhodl sám, protože zadání ani plán to neurčují. Jen doplňovat,
nikdy nepřepisovat. Pozdější změnu zapsat jako nový záznam s odkazem na původní.

Formát:

```
## YYYY-MM-DD <ticket> <krátký název>
**Kdo:** be-dev / fe-dev / hlavní agent
**Rozhodnutí:** ...
**Proč:** ...
**Alternativy:** ...
**Stav:** čeká na potvrzení / potvrzeno Janem YYYY-MM-DD
```

## 2026-12-06 plán Identifikátory anglicky, výčty podle zadání
**Kdo:** hlavní agent
**Rozhodnutí:** kód a API anglicky (`Prototype`, `versionNumber`), hodnoty výčtů a názvy kroků
přesně podle T5 a BPMN (`NOVY_PROTOTYP`, „Uložit archiv jako novou verzi“).
**Proč:** výčty a kroky se objevují v AK a v UI, přímá dohledatelnost k zadání; zbytek je běžná
konvence kódu.
**Stav:** čeká na potvrzení

## 2026-12-06 plán Simulace chyb přepínačem DEMO_FAULTS
**Kdo:** hlavní agent
**Rozhodnutí:** viz `plan.md`, odstavec Simulace chyb.
**Proč:** AK-12, 13, 22, 26, 27 vyžadují simulaci a na nasazené aplikaci je jinak nejde předvést.
**Alternativy:** druhý S3 klíč jen pro čtení (realističtější, ale další krok na infře).
**Stav:** čeká na potvrzení

## 2026-12-06 plán Nasazení bez registry
**Kdo:** hlavní agent podle Jana („ideálně bez registry“)
**Rozhodnutí:** `docker save` a import do containerd na workerech, `imagePullPolicy: IfNotPresent`.
**Proč:** registry v homelabu zatím není.
**Cena:** import ručně na každý worker při každém vydání; pod naplánovaný na worker bez image nenastartuje.
**Stav:** čeká na potvrzení

## 2026-12-06 plán Realm Keycloaku
**Kdo:** Jan
**Rozhodnutí:** realm `prototypy`. Do produkce jde bez účtů, účty si Jan spravuje sám. Testovací
účty jen v lokálním docker compose.
**Stav:** potvrzeno Janem 2026-12-06
