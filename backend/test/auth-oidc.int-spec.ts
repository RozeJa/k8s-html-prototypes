import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import {
  createFrontendDist,
  createTestApp,
  findSetCookie,
  isCleared,
  keycloakLogin,
  locationOf,
  oidcDiscovery,
  portalHost,
  SECURE_SESSION_COOKIE,
  SESSION_COOKIE,
  setCookies,
  testUsers,
  type FrontendDist,
  type OidcDiscovery,
  type TestApp,
} from './harness';

// Host and port of the redirect URI registered in the local Keycloak (docker/keycloak/init.mjs).
const localPortal = 'portal.proto.localhost:3000';
const callbackUrl = `http://${localPortal}/auth/callback`;

describe('B02 bod 1, AK-01: přihlášení přes Keycloak (OIDC, code + PKCE)', () => {
  let t: TestApp;
  let dist: FrontendDist;
  let oidc: OidcDiscovery;

  beforeAll(async () => {
    dist = createFrontendDist();
    process.env.FRONTEND_DIST_DIR = dist.dir;
    t = await createTestApp();
    oidc = await oidcDiscovery();
  });

  afterAll(async () => {
    await t.close();
    dist.remove();
  });

  const browser = () => request.agent(t.url).host(localPortal);

  async function startLogin(agent = browser(), returnTo?: string) {
    const res = await agent
      .get('/auth/login')
      .query(returnTo === undefined ? {} : { returnTo })
      .redirects(0)
      .expect(302);
    return { agent, res, authUrl: new URL(locationOf(res)) };
  }

  /** Path and query Keycloak redirects back to after `username` logs in. */
  async function callbackPath(authUrl: URL, username = 'jnovak') {
    const callback = await keycloakLogin(authUrl.toString(), username);
    return `${callback.pathname}${callback.search}`;
  }

  async function loggedIn(): Promise<{
    agent: TestAgent;
    callback: string;
    res: request.Response;
  }> {
    const { agent, authUrl } = await startLogin();
    const callback = await callbackPath(authUrl);
    const res = await agent.get(callback).redirects(0).expect(302);
    return { agent, callback, res };
  }

  it('AK-01: nepřihlášený GET / dostane 302 na /auth/login', async () => {
    const res = await browser().get('/').redirects(0).expect(302);

    expect(locationOf(res)).toBe('/auth/login');
  });

  it('AK-01: /auth/login přesměruje na autorizační endpoint lokálního Keycloaku s code_challenge', async () => {
    const { authUrl } = await startLogin();

    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(oidc.authorization_endpoint);
    const q = authUrl.searchParams;
    expect(q.get('response_type')).toBe('code');
    expect(q.get('client_id')).toBe('portal');
    expect(q.get('redirect_uri')).toBe(callbackUrl);
    expect(q.get('scope')?.split(' ')).toContain('openid');
    expect(q.get('code_challenge_method')).toBe('S256');
    // base64url of a SHA-256 digest
    expect(q.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(q.get('state')?.length).toBeGreaterThanOrEqual(16);
    expect(q.get('nonce')?.length).toBeGreaterThanOrEqual(16);
  });

  it('každé přihlášení má vlastní state, nonce a code_challenge', async () => {
    const a = (await startLogin()).authUrl.searchParams;
    const b = (await startLogin()).authUrl.searchParams;

    for (const name of ['state', 'nonce', 'code_challenge'])
      expect(a.get(name)).not.toBe(b.get(name));
  });

  it('redirect_uri vychází z adresy portálu, za proxy s HTTPS je https', async () => {
    const res = await request(t.url)
      .get('/auth/login')
      .set('Host', 'portal.proto.localhost')
      .set('X-Forwarded-Proto', 'https')
      .redirects(0)
      .expect(302);

    expect(new URL(locationOf(res)).searchParams.get('redirect_uri')).toBe(
      'https://portal.proto.localhost/auth/callback',
    );
  });

  it('state a verifier jdou do krátké cookie: HttpOnly, SameSite=Lax, bez Domain, nejvýš 15 minut', async () => {
    const { res } = await startLogin();

    const cookies = setCookies(res);
    expect(cookies.length).toBeGreaterThan(0);
    for (const cookie of cookies) {
      expect(cookie.name).not.toBe(SESSION_COOKIE);
      expect(cookie.attributes['httponly']).toBe(true);
      expect(String(cookie.attributes['samesite']).toLowerCase()).toBe('lax');
      expect(cookie.attributes['domain']).toBeUndefined();
      const maxAge = Number(cookie.attributes['max-age']);
      expect(maxAge).toBeGreaterThan(0);
      expect(maxAge).toBeLessThanOrEqual(15 * 60);
    }
  });

  it('AK-01: po přihlášení jnovak v Keycloaku je uživatel zpět na / se session', async () => {
    const { agent, authUrl } = await startLogin();

    const callback = await keycloakLogin(authUrl.toString(), 'jnovak');
    expect(`${callback.origin}${callback.pathname}`).toBe(callbackUrl);

    const res = await agent.get(`${callback.pathname}${callback.search}`).redirects(0).expect(302);
    expect(locationOf(res)).toBe('/');
    expect(findSetCookie(res, SESSION_COOKIE)?.value).toBeTruthy();

    const me = await agent.get('/api/me').expect(200);
    expect(me.body).toEqual(testUsers.jnovak);

    const home = await agent.get('/').expect(200);
    expect(home.text).toBe(dist.indexHtml);
  });

  describe('Q01a postřeh 5: návrat na původní adresu po přihlášení', () => {
    /** Where the callback sends the user after logging in started with `returnTo`. */
    async function landing(returnTo?: string, agent = browser()): Promise<string> {
      const { authUrl } = await startLogin(agent, returnTo);
      const res = await agent
        .get(await callbackPath(authUrl))
        .redirects(0)
        .expect(302);
      expect(findSetCookie(res, SESSION_COOKIE)?.value).toBeTruthy();
      return locationOf(res);
    }

    it.each([
      '/historie',
      `/prototypy/0b9e6c1e-7f2a-4a57-9d55-3f1f5e1c2a10`,
      '/historie?subdomain=demo-klient&od=2026-11-01',
      '/prototypy/novy#x',
    ])('relativní cesta %s: po přihlášení 302 přesně na ni', async (returnTo) => {
      expect(await landing(returnTo)).toBe(returnTo);
    });

    it.each([
      ['bez returnTo', undefined],
      ['prázdné', ''],
      ['jiný web přes //', '//evil.example/'],
      ['jiný web přes /\\', '/\\evil.example/'],
      ['jiný web přes \\\\', '\\\\evil.example/'],
      ['absolutní https', 'https://evil.example/'],
      ['absolutní na portál', `http://${localPortal}/historie`],
      ['schéma javascript', 'javascript:alert(1)'],
      ['bez lomítka', 'historie'],
      ['tabulátor, který prohlížeč z cesty vypustí', '/\t/evil.example/'],
      ['konec řádku', '/\r\nSet-Cookie: x=1'],
      ['příliš dlouhá', `/${'a'.repeat(4000)}`],
    ])('otevřené přesměrování: %s vede po přihlášení na /', async (_name, returnTo) => {
      expect(await landing(returnTo)).toBe('/');
    });

    it('returnTo patří k přihlášení se stejným state, souběžné přihlášení v jiném panelu ho nepřepíše', async () => {
      const agent = browser();
      const first = await startLogin(agent, '/historie');
      await startLogin(agent, '/prototypy/novy');

      const res = await agent
        .get(await callbackPath(first.authUrl))
        .redirects(0)
        .expect(302);
      expect(locationOf(res)).toBe('/historie');
    });

    it('SPA bez session, přihlášení a návrat na hluboký odkaz', async () => {
      const agent = browser();
      const deep = '/historie?subdomain=demo-klient';
      const gate = await agent.get(deep).redirects(0).expect(302);

      const login = await agent.get(locationOf(gate)).redirects(0).expect(302);
      const res = await agent
        .get(await callbackPath(new URL(locationOf(login))))
        .redirects(0)
        .expect(302);

      expect(locationOf(res)).toBe(deep);
      const page = await agent.get(deep).expect(200);
      expect(page.text).toBe(dist.indexHtml);
    });
  });

  it('callback s jiným state session nevytvoří', async () => {
    const { agent, authUrl } = await startLogin();
    const callback = await keycloakLogin(authUrl.toString(), 'jnovak');
    callback.searchParams.set('state', 'podvrzeny-state-1234567890');

    const res = await agent.get(`${callback.pathname}${callback.search}`).redirects(0);

    expect(findSetCookie(res, SESSION_COOKIE)?.value ?? '').toBe('');
    expect(locationOf(res)).not.toBe('/');
    await agent.get('/api/me').expect(401);
  });

  it('callback bez cookie z /auth/login session nevytvoří (přihlášení podstrčené cizím odkazem)', async () => {
    const { authUrl } = await startLogin();
    const callback = await keycloakLogin(authUrl.toString(), 'jnovak');
    const victim = browser();

    const res = await victim.get(`${callback.pathname}${callback.search}`).redirects(0);

    expect(findSetCookie(res, SESSION_COOKIE)?.value ?? '').toBe('');
    await victim.get('/api/me').expect(401);
  });

  it('odhlášení smaže session a vrátí logoutUrl na end_session Keycloaku, který ho přijme', async () => {
    const { agent, authUrl } = await startLogin();
    const callback = await keycloakLogin(authUrl.toString(), 'jnovak');
    await agent.get(`${callback.pathname}${callback.search}`).redirects(0).expect(302);

    const res = await agent.post('/auth/logout').set('X-Portal-Request', '1').expect(200);

    const { logoutUrl } = res.body as { logoutUrl: string | null };
    expect(logoutUrl).toEqual(expect.any(String));
    const url = new URL(logoutUrl!);
    expect(`${url.origin}${url.pathname}`).toBe(oidc.end_session_endpoint);
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(`http://${localPortal}/`);
    const cleared = findSetCookie(res, SESSION_COOKIE);
    expect(cleared && isCleared(cleared)).toBe(true);
    await agent.get('/api/me').expect(401);

    // Keycloak answers an invalid client or redirect URI with 400.
    const idp = await fetch(logoutUrl!, { redirect: 'manual' });
    expect(idp.status).toBeLessThan(400);
  });

  it('B02a: callback smaže cookie přihlášení', async () => {
    const { agent, res: login } = await startLogin();
    const loginCookies = setCookies(login).map((c) => c.name);
    expect(loginCookies.length).toBeGreaterThan(0);

    const callback = await callbackPath(new URL(locationOf(login)));
    const res = await agent.get(callback).redirects(0).expect(302);

    for (const name of loginCookies) {
      const cleared = findSetCookie(res, name);
      expect(cleared && isCleared(cleared)).toBe(true);
    }
  });

  it('B02a: zrušené přihlášení u IdP cookie přihlášení také smaže', async () => {
    const { agent, res: login, authUrl } = await startLogin();
    const state = authUrl.searchParams.get('state')!;

    const res = await agent
      .get(`/auth/callback?error=access_denied&state=${state}`)
      .redirects(0)
      .expect(400);

    for (const { name } of setCookies(login)) {
      const cleared = findSetCookie(res, name);
      expect(cleared && isCleared(cleared)).toBe(true);
    }
  });

  it('B02a: tlačítko Zpět (callback znovu se session) přesměruje na / a session zůstane', async () => {
    const { agent, callback } = await loggedIn();

    const res = await agent.get(callback).redirects(0).expect(302);

    expect(locationOf(res)).toBe('/');
    expect(findSetCookie(res, SESSION_COOKIE)).toBeUndefined();
    expect((await agent.get('/api/me').expect(200)).body).toEqual(testUsers.jnovak);
  });

  it('B02a: callback s neplatným kódem se session přesměruje na /', async () => {
    const agent = browser();
    await agent.get(
      '/auth/dev-login?login=jnovak&name=Jan%20Nov%C3%A1k&email=jnovak%40example.com',
    );

    const res = await agent
      .get('/auth/callback?code=neplatny&state=podvrzeny-state-1234567890')
      .redirects(0)
      .expect(302);

    expect(locationOf(res)).toBe('/');
    await agent.get('/api/me').expect(200);
  });

  it('B02a: dvě záložky: přihlášení dokončí i první záložka, když druhá začala později', async () => {
    const agent = browser();
    const first = await startLogin(agent);
    const second = await startLogin(agent);

    const res = await agent
      .get(await callbackPath(first.authUrl))
      .redirects(0)
      .expect(302);

    expect(locationOf(res)).toBe('/');
    expect(findSetCookie(res, SESSION_COOKIE)?.value).toBeTruthy();
    expect((await agent.get('/api/me').expect(200)).body).toEqual(testUsers.jnovak);

    // The second tab completes too, as whoever logs in there.
    const other = await agent
      .get(await callbackPath(second.authUrl, 'pdvorak'))
      .redirects(0)
      .expect(302);
    expect(findSetCookie(other, SESSION_COOKIE)?.value).toBeTruthy();
    expect((await agent.get('/api/me').expect(200)).body).toEqual(testUsers.pdvorak);
  });

  it('B02a: session po přihlášení přes Keycloak se vejde do cookie (nejvýš 3 kB)', async () => {
    const { res } = await loggedIn();

    const cookie = findSetCookie(res, SESSION_COOKIE)!;
    expect(`${cookie.name}=${cookie.value}`.length).toBeLessThanOrEqual(3000);
  });

  it('B02a: odhlášení pošle id_token_hint, Keycloak odhlásí bez potvrzovací stránky', async () => {
    const { agent } = await loggedIn();

    const res = await agent.post('/auth/logout').set('X-Portal-Request', '1').expect(200);

    const { logoutUrl } = res.body as { logoutUrl: string };
    expect(new URL(logoutUrl).searchParams.get('id_token_hint')).toMatch(
      /^[\w-]+\.[\w-]+\.[\w-]+$/,
    );
    const idp = await fetch(logoutUrl, { redirect: 'manual' });
    expect(idp.status).toBe(302);
    expect(idp.headers.get('location')).toBe(`http://${localPortal}/`);
  });
});

describe('B02a: v produkci je spojení vždy HTTPS (TLS končí před Gateway)', () => {
  const productionHost = 'portal.proto.localhost';
  let t: TestApp;
  let production: TestApp;

  beforeAll(async () => {
    const env = { ...process.env };
    try {
      // The describe above leaves it pointing to a directory it has removed.
      process.env.FRONTEND_DIST_DIR = '';
      t = await createTestApp();
      Object.assign(process.env, { NODE_ENV: 'production', AUTH_DEV_LOGIN: 'false' });
      production = await createTestApp();
    } finally {
      Object.assign(process.env, env);
    }
  });

  afterAll(async () => {
    await Promise.all([t.close(), production.close()]);
  });

  /** A valid `__Host-portal_session` value; dev-login is off in production, the secret is shared. */
  async function secureSessionValue(): Promise<string> {
    const res = await t
      .portal()
      .get('/auth/dev-login?login=jnovak&name=Jan%20Nov%C3%A1k&email=jnovak%40example.com')
      .set('X-Forwarded-Proto', 'https')
      .redirects(0)
      .expect(302);
    return findSetCookie(res, SECURE_SESSION_COOKIE)!.value;
  }

  const onProduction = () => request(production.url);

  it.each([['http'], [undefined]])(
    '/auth/login s X-Forwarded-Proto %s: https redirect_uri a cookie __Host- se Secure',
    async (proto) => {
      const req = onProduction().get('/auth/login').set('Host', productionHost).redirects(0);
      if (proto) void req.set('X-Forwarded-Proto', proto);
      const res = await req.expect(302);

      expect(new URL(locationOf(res)).searchParams.get('redirect_uri')).toBe(
        `https://${productionHost}/auth/callback`,
      );
      const cookies = setCookies(res);
      expect(cookies.length).toBeGreaterThan(0);
      for (const cookie of cookies) {
        expect(cookie.name.startsWith('__Host-')).toBe(true);
        expect(cookie.attributes['secure']).toBe(true);
      }
    },
  );

  it('session se čte z __Host-portal_session i s X-Forwarded-Proto: http', async () => {
    const value = await secureSessionValue();

    const res = await onProduction()
      .get('/api/me')
      .set('Host', portalHost)
      .set('X-Forwarded-Proto', 'http')
      .set('Cookie', `${SECURE_SESSION_COOKIE}=${value}`)
      .expect(200);
    expect(res.body).toEqual(testUsers.jnovak);

    await onProduction()
      .get('/api/me')
      .set('Host', portalHost)
      .set('X-Forwarded-Proto', 'http')
      .set('Cookie', `${SESSION_COOKIE}=${value}`)
      .expect(401);
  });

  it('odhlášení smaže __Host-portal_session se Secure a vrátí https post_logout_redirect_uri', async () => {
    const value = await secureSessionValue();

    const res = await onProduction()
      .post('/auth/logout')
      .set('Host', portalHost)
      .set('X-Forwarded-Proto', 'http')
      .set('X-Portal-Request', '1')
      .set('Cookie', `${SECURE_SESSION_COOKIE}=${value}`)
      .expect(200);

    const cleared = findSetCookie(res, SECURE_SESSION_COOKIE);
    expect(cleared && isCleared(cleared)).toBe(true);
    expect(cleared?.attributes['secure']).toBe(true);
    const { logoutUrl } = res.body as { logoutUrl: string };
    expect(new URL(logoutUrl).searchParams.get('post_logout_redirect_uri')).toBe(
      `https://${productionHost}/`,
    );
  });
});
