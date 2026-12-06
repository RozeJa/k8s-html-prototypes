# Frontend Portálu prototypů

React + TypeScript, Vite, MUI s vlastním tématem (`src/theme.ts` podle `docs/design.md`),
TanStack Query, React Router. Kontrakt s backendem je `docs/api.md`, typy v `src/api/types.ts`.

V produkci frontend servíruje backend (jeden image). Vite slouží jen pro vývoj.

## Příkazy

Ve `frontend/`:

| Příkaz | Co dělá |
|---|---|
| `npm run dev` | Vite dev server na `http://localhost:5173` |
| `npm test` | komponentové testy (Vitest, React Testing Library, MSW) |
| `npm run test:watch` | testy v režimu sledování |
| `npm run typecheck` | kontrola typů |
| `npm run lint` | ESLint |
| `npm run build` | produkční sestavení do `dist/` |

## Vývoj bez backendu (MSW)

```sh
VITE_MSW=true npm run dev
```

API odpovídá Mock Service Worker v prohlížeči z handlerů a dat v `src/test/handlers.ts`
a `src/test/fixtures.ts`, stejných jako v testech. Přihlášený je `jnovak`, odhlášení přejde
na `logoutUrl` z fixtures (bez běžícího Keycloaku skončí chybou stránky, to je v pořádku).
Kód MSW a handlery do produkčního sestavení nejdou (načítají se jen v `npm run dev`
s `VITE_MSW=true`). Soubor `mockServiceWorker.js` v `dist/` je, protože Vite kopíruje `public/`,
ale aplikace ho mimo vývoj nikdy nezaregistruje.

## Vývoj proti backendu (proxy)

Vite přeposílá `/api` a `/auth` na backend, ostatní cesty obsluhuje sám.

1. Spusťte závislosti a backend podle kořenového `README.md` (v kořeni repa
   `docker compose up -d --wait` a `npm run dev`). Backend musí mít v `.env` `AUTH_DEV_LOGIN=true`.
2. Ve `frontend/` spusťte `npm run dev`.
3. Přihlaste se přes vývojové přihlášení na adrese Vite, aby cookie vznikla pro `localhost:5173`:
   `http://localhost:5173/auth/dev-login?login=jnovak&name=Jan%20Nov%C3%A1k&email=jnovak@example.com`
   a pak otevřete `http://localhost:5173/`.

Plné přihlášení přes Keycloak přes Vite nefunguje: návratová adresa míří na backend a cookie
vznikne tam (viz `docs/open-questions.md`, Q-F01-1). Pro ověření SSO otevřete přímo backend.

Cíl proxy určuje proměnná `PORTAL_BACKEND_URL`, výchozí `http://portal.proto.localhost:3000`.
Proxy přepisuje hlavičku `Host` na cíl, protože backend podle ní rozlišuje portál a prototypy.

```sh
PORTAL_BACKEND_URL=http://portal.proto.localhost:3001 npm run dev
```

## Struktura

- `src/api/` klient (`credentials: 'same-origin'`, `X-Portal-Request: 1` na měnících požadavcích,
  `401` přesměruje na `/auth/login`), typy kontraktu, sdílené dotazy.
- `src/layout/` horní lišta se záložkami a rozvržení stránek.
- `src/pages/` jedna komponenta na routu (`src/routes.tsx`).
- `src/format.ts` čas `1. 11. 2026 14:05`, velikost `12,4 MB`, české tvary množného čísla.
- `src/fonts.css` IBM Plex Sans a Mono z `@fontsource`, jen subsety latin a latin-ext.
- `src/test/` sdílená testovací infrastruktura a MSW. Výchozí handlery multipart tělo nečtou
  (se souborem v jsdom zatuhne), odeslanou FormData zachytí `captureFormData()` z `src/test/formData.ts`.
