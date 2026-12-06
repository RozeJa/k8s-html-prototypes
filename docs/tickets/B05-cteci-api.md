# B05 Čtecí API: konfigurace, seznam, detail, historie

**Zadání:** FR-02, FR-10, FR-17, NFR-05, AK-18, AK-20, AK-21, AK-15 (bez úprav historie), `docs/api.md`
**Závisí na:** B02

## Rozsah

`GET /api/config`, `GET /api/prototypes`, `GET /api/prototypes/:id`, `GET /api/history` (filtr
subdoména a období `[from, to)`, souhrn `total` a `failed`), `GET /api/history/subdomains`
(včetně smazaných). Vše jen pro přihlášené. Historie nemá žádný zápisový endpoint.

## Akceptační kritéria ticketu

1. AK-20: seznam jen s aktivním `demo-klient`, verze 2, `jnovak`, čas nahrání aktuální verze.
2. AK-21: detail se 3 verzemi seřazenými od nejvyšší, `current` u verze 2, 4 záznamy historie.
3. AK-18: listopad 4 záznamy, souhrn 4/1; listopad + `demo-klient` 3 záznamy, souhrn 3/1.
4. Detail smazaného prototypu 404, `DELETE`/`PUT` na historii 404 nebo 405.
5. Tvar odpovědí přesně podle `docs/api.md`.

## Testy (píšou se první)

Integrační, data založená přímo v DB.

## Review

- Kolo 1: SCHVALENO. Doporučení přesunutá: `/api/history/subdomains` přes `groupBy` místo načtení
  celé historie (B07) a test detailu, kde je aktuální jiná než druhá nejvyšší verze (B08, po návratu na v1).
