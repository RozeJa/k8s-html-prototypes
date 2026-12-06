# B02 Přihlášení OIDC a ochrana portálu

**Zadání:** FR-01, NFR-01, AK-01, `docs/api.md` (Přihlášení), `docs/plan.md` (Bezpečnost)
**Závisí na:** B01

## Cíl

Portál pustí jen přihlášeného uživatele přes firemní SSO (Keycloak, OIDC). Aplikace nemá role.

## Rozsah

- `openid-client` (aktuální major), discovery z `OIDC_ISSUER`, authorization code + PKCE, `state`,
  `nonce`. Login, jméno a e-mail z ID tokenu (`preferred_username`, `name`, `email`).
- Session v šifrované cookie (JWE, platnost 8 h). Na HTTPS název `__Host-portal_session`, `Secure`;
  lokálně na HTTP `portal_session`. Vždy `HttpOnly`, `SameSite=Lax`, `Path=/`, bez `Domain`.
- Ochrana: `/api/*` bez session `401`; SPA cesty bez session `302 /auth/login`; volné jsou
  `/assets/*`, `/healthz`, `/auth/*`. Hosty prototypů se přihlášení netýkají vůbec.
- Měnící požadavky na `/api/*` bez `X-Portal-Request: 1` vrací `403`.
- `GET /api/me`, `POST /auth/logout` (vrátí `logoutUrl` na end_session IdP).
- `/auth/dev-login` jen při `AUTH_DEV_LOGIN=true`. Se `NODE_ENV=production` aplikace odmítne nastartovat.
- Pomocník pro testy `loginAs(user)` vracející supertest agenta se session.

## Mimo rozsah

Role a oprávnění (NFR-01 je výslovně nemá), ukládání uživatelů (T5 kap. 5).

## Akceptační kritéria ticketu

1. AK-01: nepřihlášený `GET /` -> `302 /auth/login` -> `302` na autorizační endpoint lokálního
   Keycloaku s `code_challenge`. Po přihlášení `jnovak` v prohlížeči je uživatel zpět na `/`.
2. `/api/me` bez session `401`, po dev-login `200` s loginem, jménem a e-mailem.
3. `POST` na `/api/*` se session, ale bez hlavičky `X-Portal-Request` vrací `403`.
4. Pozměněná nebo prošlá cookie = nepřihlášen.
5. `AUTH_DEV_LOGIN=true` + `NODE_ENV=production` = start selže. Bez příznaku je `/auth/dev-login` `404`.

## Testy (píšou se první)

Integrační testy bodů 1 až 5 (bod 1 do přesměrování na Keycloak, discovery proti Keycloaku
z docker compose). Atributy cookie.

## Pasti a poznámky

- Prototypy běží na sesterských subdoménách (same-site), proto hlavička proti CSRF a cookie bez `Domain`.
- Reviewer ověří skutečné přihlášení přes Keycloak v prohlížeči.

## Review

- Kolo 1: SCHVALENO (22 mutací, 5 přežilo). Doporučení řešená doladěním B02a: callback se session
  vrací 400 (dvě záložky, tlačítko Zpět), chybí test 403 u POST /auth/logout a smazání login cookie,
  `GET /assets/` vrací 500, v produkci se spoléhá na X-Forwarded-Proto (cookie bez `__Host-`),
  potvrzovací stránka odhlášení v Keycloaku (chybí id_token_hint), chybí test FRONTEND_DIST_DIR.
- B02a (doladění) kolo 1: SCHVALENO. Doporučení přesunutá do D01 (NODE_ENV v compose profilu app,
  test limitu rozpracovaných přihlášení, úklid DB při selhání bucketu).
