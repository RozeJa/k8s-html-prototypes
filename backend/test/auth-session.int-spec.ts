import request from 'supertest';
import {
  cookieLifetime,
  createTestApp,
  findSetCookie,
  isCleared,
  keycloakLogin,
  locationOf,
  portalHost,
  SECURE_SESSION_COOKIE,
  SESSION_COOKIE,
  SESSION_SECONDS,
  startApp,
  testUsers,
  type TestApp,
} from './harness';

const unauthorized = { message: 'Nepřihlášen' };

function devLoginQuery(user = testUsers.jnovak) {
  return new URLSearchParams({ ...user }).toString();
}

describe('B02: session a dev-login', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  /** Raw value of the session cookie that dev-login sets. */
  async function sessionCookie(user = testUsers.jnovak): Promise<string> {
    const res = await t
      .portal()
      .get(`/auth/dev-login?${devLoginQuery(user)}`)
      .redirects(0);
    return findSetCookie(res, SESSION_COOKIE)!.value;
  }

  const me = (cookie: string) =>
    request(t.url)
      .get('/api/me')
      .set('Host', portalHost)
      .set('Cookie', `${SESSION_COOKIE}=${cookie}`);

  describe('B02 bod 2: GET /api/me', () => {
    it('bez session vrací 401 Nepřihlášen', async () => {
      const res = await t.portal().get('/api/me').expect(401);

      expect(res.body).toEqual(unauthorized);
    });

    it('dev-login nastaví session a přesměruje na /', async () => {
      const res = await t
        .portal()
        .get(`/auth/dev-login?${devLoginQuery()}`)
        .redirects(0)
        .expect(302);

      expect(locationOf(res)).toBe('/');
      expect(findSetCookie(res, SESSION_COOKIE)?.value).toBeTruthy();
    });

    it('po dev-login vrací 200 s loginem, jménem a e-mailem', async () => {
      const agent = await t.loginAs('jnovak');

      const res = await agent.get('/api/me').expect(200);

      expect(res.body).toEqual(testUsers.jnovak);
    });

    it('jméno s diakritikou projde beze změny a každý vidí sám sebe', async () => {
      const novak = await t.loginAs('jnovak');
      const dvorakova = await t.loginAs('pdvorak');

      expect((await dvorakova.get('/api/me').expect(200)).body).toEqual(testUsers.pdvorak);
      expect((await novak.get('/api/me').expect(200)).body).toEqual(testUsers.jnovak);
    });
  });

  describe('B02: atributy session cookie', () => {
    it('lokálně na HTTP: portal_session, HttpOnly, SameSite=Lax, Path=/, bez Domain a Secure, 8 h', async () => {
      const res = await t.portal().get(`/auth/dev-login?${devLoginQuery()}`).redirects(0);

      const cookie = findSetCookie(res, SESSION_COOKIE)!;
      expect(cookie).toBeDefined();
      expect(cookie.attributes['httponly']).toBe(true);
      expect(String(cookie.attributes['samesite']).toLowerCase()).toBe('lax');
      expect(cookie.attributes['path']).toBe('/');
      expect(cookie.attributes['domain']).toBeUndefined();
      expect(cookie.attributes['secure']).toBeUndefined();
      expect(Math.abs(cookieLifetime(cookie)! - SESSION_SECONDS)).toBeLessThanOrEqual(60);
    });

    it('na HTTPS (X-Forwarded-Proto: https): __Host-portal_session se Secure a session funguje', async () => {
      const res = await t
        .portal()
        .get(`/auth/dev-login?${devLoginQuery()}`)
        .set('X-Forwarded-Proto', 'https')
        .redirects(0);

      expect(findSetCookie(res, SESSION_COOKIE)).toBeUndefined();
      const cookie = findSetCookie(res, SECURE_SESSION_COOKIE)!;
      expect(cookie).toBeDefined();
      expect(cookie.attributes['secure']).toBe(true);
      expect(cookie.attributes['httponly']).toBe(true);
      expect(String(cookie.attributes['samesite']).toLowerCase()).toBe('lax');
      expect(cookie.attributes['path']).toBe('/');
      expect(cookie.attributes['domain']).toBeUndefined();
      expect(Math.abs(cookieLifetime(cookie)! - SESSION_SECONDS)).toBeLessThanOrEqual(60);

      const meRes = await request(t.url)
        .get('/api/me')
        .set('Host', portalHost)
        .set('X-Forwarded-Proto', 'https')
        .set('Cookie', `${SECURE_SESSION_COOKIE}=${cookie.value}`)
        .expect(200);
      expect(meRes.body).toEqual(testUsers.jnovak);
    });

    it('hodnota je JWE a neprozradí login, jméno ani e-mail', async () => {
      const value = await sessionCookie();

      const parts = value.split('.');
      expect(parts).toHaveLength(5);
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as { enc?: string };
      expect(header.enc).toBeTruthy();
      const readable = [value, ...parts.map((p) => Buffer.from(p, 'base64url').toString('latin1'))];
      for (const text of readable)
        for (const secret of ['jnovak', 'example.com']) expect(text).not.toContain(secret);
    });
  });

  describe('B02 bod 4: pozměněná nebo prošlá cookie = nepřihlášen', () => {
    // Flips one character so the value stays valid base64url.
    const flip = (value: string, index: number) =>
      value.slice(0, index) + (value[index] === 'A' ? 'B' : 'A') + value.slice(index + 1);

    it.each([
      [
        'změněný šifrový text',
        (v: string) => flip(v, v.split('.').slice(0, 3).join('.').length + 5),
      ],
      ['změněný autentizační tag', (v: string) => flip(v, v.length - 2)],
      ['změněná hlavička', (v: string) => flip(v, 3)],
      ['useknutá hodnota', (v: string) => v.slice(0, -10)],
      ['nesmysl', () => 'abc'],
      [
        'nešifrovaná data s loginem',
        () => Buffer.from(JSON.stringify(testUsers.jnovak)).toString('base64url'),
      ],
    ])('%s: /api/me vrací 401 a / přesměruje na přihlášení', async (_name, tamper) => {
      const cookie = tamper(await sessionCookie());

      const res = await me(cookie).expect(401);
      expect(res.body).toEqual(unauthorized);
      const home = await request(t.url)
        .get('/')
        .set('Host', portalHost)
        .set('Cookie', `${SESSION_COOKIE}=${cookie}`)
        .redirects(0)
        .expect(302);
      expect(locationOf(home)).toBe('/auth/login');
    });

    it('cookie zašifrovaná jiným SESSION_SECRET neplatí', async () => {
      process.env.SESSION_SECRET = 'jiny-session-secret-alespon-32-znaku!!';
      const other = await createTestApp();
      try {
        const res = await request(other.url)
          .get(`/auth/dev-login?${devLoginQuery()}`)
          .set('Host', portalHost)
          .redirects(0)
          .expect(302);
        const foreign = findSetCookie(res, SESSION_COOKIE)!.value;

        await me(foreign).expect(401);
      } finally {
        await other.close();
      }
    });

    describe('platnost 8 hodin', () => {
      // Only Date is faked, the HTTP server and the client keep real timers.
      function travelTo(time: number) {
        jest.useFakeTimers({
          now: time,
          doNotFake: [
            'hrtime',
            'nextTick',
            'performance',
            'queueMicrotask',
            'setImmediate',
            'clearImmediate',
            'setInterval',
            'clearInterval',
            'setTimeout',
            'clearTimeout',
          ],
        });
      }

      afterEach(() => {
        jest.useRealTimers();
      });

      it('cookie je platná ještě po 7 h 59 min', async () => {
        const start = Date.now();
        const cookie = await sessionCookie();

        travelTo(start + SESSION_SECONDS * 1000 - 60_000);

        await me(cookie).expect(200);
      });

      it('prošlá cookie (8 h 1 min) = 401, i když ji prohlížeč pošle', async () => {
        const start = Date.now();
        const cookie = await sessionCookie();

        travelTo(start + SESSION_SECONDS * 1000 + 60_000);

        expect((await me(cookie).expect(401)).body).toEqual(unauthorized);
      });
    });
  });

  describe('B02: odhlášení', () => {
    it('POST /auth/logout vrátí 200 s logoutUrl a smaže session cookie', async () => {
      const agent = await t.loginAs('jnovak');

      const res = await agent.post('/auth/logout').set('X-Portal-Request', '1').expect(200);

      expect(res.body).toEqual({ logoutUrl: expect.any(String) as unknown });
      const cleared = findSetCookie(res, SESSION_COOKIE);
      expect(cleared && isCleared(cleared)).toBe(true);
      await agent.get('/api/me').expect(401);
    });

    it('B02a: POST /auth/logout bez X-Portal-Request vrací 403 a session nesmaže', async () => {
      const agent = await t.loginAs('jnovak');

      const res = await agent.post('/auth/logout').expect(403);

      expect(findSetCookie(res, SESSION_COOKIE)).toBeUndefined();
      await agent.get('/api/me').expect(200);
    });
  });

  describe('D01 (review B02a): cookie přihlášení drží nejvýš 3 rozpracovaná přihlášení', () => {
    it('čtvrté přihlášení vytlačí nejstarší, nejstarší ze zbylých tří jde dokončit', async () => {
      // Host and port of the redirect URI registered in the local Keycloak.
      const agent = request.agent(t.url).host('portal.proto.localhost:3000');
      const authUrls: string[] = [];
      for (let i = 0; i < 4; i++) {
        const res = await agent.get('/auth/login').redirects(0).expect(302);
        authUrls.push(locationOf(res));
      }
      const finish = async (authUrl: string) => {
        const callback = await keycloakLogin(authUrl, 'jnovak');
        return agent.get(`${callback.pathname}${callback.search}`).redirects(0);
      };

      const oldest = await finish(authUrls[0]);
      expect(oldest.status).toBe(400);
      expect(findSetCookie(oldest, SESSION_COOKIE)).toBeUndefined();

      const kept = await finish(authUrls[1]);
      expect(kept.status).toBe(302);
      expect(findSetCookie(kept, SESSION_COOKIE)?.value).toBeTruthy();
      expect((await agent.get('/api/me').expect(200)).body).toEqual(testUsers.jnovak);
    });
  });
});

describe('B02 bod 5: /auth/dev-login jen s AUTH_DEV_LOGIN=true', () => {
  it('bez příznaku je /auth/dev-login 404 a session nevznikne', async () => {
    process.env.AUTH_DEV_LOGIN = 'false';
    const t = await createTestApp();
    try {
      const res = await t
        .portal()
        .get(`/auth/dev-login?${devLoginQuery()}`)
        .redirects(0)
        .expect(404);

      expect(findSetCookie(res, SESSION_COOKIE)).toBeUndefined();
    } finally {
      await t.close();
    }
  });

  it('AUTH_DEV_LOGIN=true s NODE_ENV=production: aplikace nenastartuje a řekne proč', async () => {
    const { exitCode, output } = await startApp({
      ...process.env,
      NODE_ENV: 'production',
      AUTH_DEV_LOGIN: 'true',
    });

    expect(output).not.toContain('successfully started');
    expect(output).toContain('AUTH_DEV_LOGIN');
    expect(exitCode).not.toBe(0);
    expect(exitCode).not.toBeNull();
  });

  // Control for the test above: production itself is fine.
  it('NODE_ENV=production bez AUTH_DEV_LOGIN nastartuje', async () => {
    const { output } = await startApp({
      ...process.env,
      NODE_ENV: 'production',
      AUTH_DEV_LOGIN: 'false',
    });

    expect(output).toContain('successfully started');
  });
});
