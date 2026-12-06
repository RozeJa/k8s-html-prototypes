# F01 FE základ, vizuální styl, přihlášení na straně FE

**Zadání:** FR-01, NFR-08, `docs/design.md`, `docs/api.md`
**Závisí na:** - (proti MSW podle kontraktu)

## Cíl

Kostra FE a vizuální jazyk, na kterém stojí všechny obrazovky. Tady se rozhoduje, jestli appka
nebude vypadat jako generická AI aplikace: téma MUI musí přepsat výchozí vzhled úplně.

## Rozsah

- `frontend/`: Vite, React, TypeScript, React Router, TanStack Query, MUI s tématem přesně podle
  `docs/design.md` (barvy, Plex Sans a Plex Mono přes `@fontsource`, zaoblení 2px, `elevation: 0`,
  přepsané komponenty Button, TextField, Table, Dialog, Tabs).
- API klient: `credentials: 'same-origin'`, na měnících požadavcích `X-Portal-Request: 1`, `401` ->
  `window.location.assign('/auth/login')`. Typy z `docs/api.md` v jednom souboru.
- Rozvržení: horní lišta, záložky „Prototypy“ a „Historie nasazení“, login a „Odhlásit“
  (`POST /auth/logout`, pak `logoutUrl` nebo `/auth/login`).
- Routy: `/`, `/prototypy/novy`, `/prototypy/:id`, `/prototypy/:id/nova-verze`, `/historie`
  (zatím prázdné stránky s nadpisem).
- Formátování: datum `1. 11. 2026 14:05`, velikost `12,4 MB`, české tvary množného čísla.
- Vite dev server s proxy `/api` a `/auth` na backend, postup v `README.md`.
- Vitest + RTL + MSW, fixtures podle `docs/api.md` sdílené všemi testy.

## Akceptační kritéria ticketu

1. Lišta ukazuje login z `/api/me`, `401` přesměruje na `/auth/login`.
2. Odhlášení zavolá logout a přejde na `logoutUrl`.
3. Měnící požadavek klienta nese `X-Portal-Request: 1`.
4. Reviewer na snímku obrazovky nenajde nic ze seznamu „Zakázáno“ v `docs/design.md`.

## Testy (píšou se první)

Komponentové: lišta a uživatel, přesměrování při 401, odhlášení, klient a hlavička, formátovací funkce.

- Kolo 1: VRACENO. Blokující: chybějící routa `*` a errorElement, zamrzající multipart handler MSW.
- Kolo 2: SCHVALENO. Nevyřešená doporučení: `/prototypy` bez lomítka ukáže 404 bez aktivní záložky;
  `mockServiceWorker.js` se kopíruje do `dist/` (neregistruje se, řešit případně v D01); průběh
  nahrávání nejde testovat přes MSW (zapsáno v decisions-log).
