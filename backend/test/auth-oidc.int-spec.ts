import request from 'supertest';
import {
  createFrontendDist,
  createTestApp,
  findSetCookie,
  isCleared,
  keycloakLogin,
  locationOf,
  oidcDiscovery,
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

  async function startLogin(agent = browser()) {
    const res = await agent.get('/auth/login').redirects(0).expect(302);
    return { agent, res, authUrl: new URL(locationOf(res)) };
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
});
