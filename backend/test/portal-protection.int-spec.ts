import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import {
  createFrontendDist,
  createTestApp,
  findSetCookie,
  locationOf,
  portalHost,
  SESSION_COOKIE,
  type FrontendDist,
  type TestApp,
} from './harness';

const unauthorized = { message: 'Nepřihlášen' };
const someId = '0b9e6c1e-7f2a-4a57-9d55-3f1f5e1c2a10';
const spaPaths = ['/', '/prototypy/novy', `/prototypy/${someId}`, '/historie'];
const prototypeHost = 'demo.proto.localhost';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const call = (agent: TestAgent, method: Method, path: string) =>
  agent[method.toLowerCase() as Lowercase<Method>](path);

describe('B02: ochrana portálu a servírování sestaveného FE', () => {
  let t: TestApp;
  let dist: FrontendDist;

  beforeAll(async () => {
    dist = createFrontendDist();
    process.env.FRONTEND_DIST_DIR = dist.dir;
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
    dist.remove();
  });

  const user = () => t.loginAs('jnovak');

  describe('SPA cesty (FR-01)', () => {
    it('AK-01: bez session / přesměruje 302 na /auth/login', async () => {
      const res = await t.portal().get('/').redirects(0).expect(302);

      expect(locationOf(res)).toBe('/auth/login');
    });

    it.each([
      ...spaPaths.slice(1),
      '/neznama/cesta',
      '/historie?subdomain=demo-klient&od=2026-11-01',
    ])(
      'AK-01, Q01a postřeh 5: bez session %s přesměruje 302 na /auth/login s původní cestou v returnTo',
      async (path) => {
        const res = await t.portal().get(path).redirects(0).expect(302);

        const location = new URL(locationOf(res), 'http://portal.invalid');
        expect(location.pathname).toBe('/auth/login');
        expect([...location.searchParams.keys()]).toEqual(['returnTo']);
        expect(location.searchParams.get('returnTo')).toBe(path);
      },
    );

    it.each([...spaPaths, '/neznama/cesta'])(
      'se session %s vrátí index.html sestaveného FE',
      async (path) => {
        const res = await (await user()).get(path).expect(200);

        expect(res.headers['content-type']).toMatch(/^text\/html/);
        expect(res.text).toBe(dist.indexHtml);
      },
    );

    // A cached index.html would keep pointing at assets of the previous build.
    it('index.html se nekešuje bez ověření', async () => {
      const res = await (await user()).get('/').expect(200);

      expect(res.headers['cache-control']).toMatch(/no-cache|no-store/);
    });
  });

  describe('statické soubory FE /assets/*', () => {
    it('jdou bez session', async () => {
      const res = await t.portal().get(dist.asset.path).expect(200);

      expect(res.headers['content-type']).toMatch(/^(text|application)\/javascript/);
      expect(res.text).toBe(dist.asset.body);
    });

    it('jdou i se session', async () => {
      const res = await (await user()).get(dist.asset.path).expect(200);

      expect(res.text).toBe(dist.asset.body);
    });

    it('chybějící soubor je 404, ne index.html ani přesměrování', async () => {
      for (const agent of [t.portal(), await user()]) {
        const res = await agent.get('/assets/neexistuje-123.js').redirects(0).expect(404);
        expect(res.text).not.toBe(dist.indexHtml);
      }
    });

    it.each(['/assets/', '/assets/podslozka/'])(
      'B02a: %s bez souboru je 404, ne chyba serveru',
      async (path) => {
        for (const agent of [t.portal(), await user()])
          await agent.get(path).redirects(0).expect(404);
      },
    );

    it.each([
      '/assets/%2e%2e/%2e%2e/secret.txt',
      '/assets/..%2f..%2fsecret.txt',
      '/%2e%2e/secret.txt',
    ])('soubor mimo adresář FE nevydá (%s)', async (path) => {
      for (const agent of [t.portal(), await user()]) {
        const res = await agent.get(path).redirects(0);
        expect(res.text ?? '').not.toContain(dist.outsideFile.body);
      }
    });
  });

  describe('volné cesty', () => {
    it('/healthz jde bez session', async () => {
      await t.portal().get('/healthz').expect(200);
    });

    it('/auth/login jde bez session a nevede zpět na sebe', async () => {
      const res = await t.portal().get('/auth/login').redirects(0).expect(302);

      expect(locationOf(res)).not.toBe('/auth/login');
    });
  });

  describe('/api/* bez session vrací 401', () => {
    it.each<[Method, string]>([
      ['GET', '/api/me'],
      ['GET', '/api/prototypes'],
      ['GET', '/api/history'],
      ['GET', '/api/neexistuje'],
      ['POST', '/api/prototypes'],
      ['DELETE', `/api/prototypes/${someId}`],
    ])('%s %s', async (method, path) => {
      const res = await call(t.portal(), method, path)
        .set('X-Portal-Request', '1')
        .redirects(0)
        .expect(401);

      expect(res.body).toEqual(unauthorized);
    });

    it('se session neznámá cesta /api/* je 404 v JSON, ne index.html', async () => {
      const res = await (await user()).get('/api/neexistuje').expect(404);

      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.text).not.toBe(dist.indexHtml);
    });
  });

  describe('B02 bod 3: měnící požadavky na /api/* vyžadují X-Portal-Request: 1', () => {
    const mutating: [Method, string][] = [
      ['POST', '/api/prototypes'],
      ['POST', `/api/prototypes/${someId}/versions`],
      ['POST', `/api/prototypes/${someId}/current-version`],
      ['DELETE', `/api/prototypes/${someId}`],
      ['PUT', '/api/history'],
      ['PATCH', `/api/prototypes/${someId}`],
    ];

    it.each(mutating)('se session, ale bez hlavičky: %s %s vrací 403', async (method, path) => {
      await call(await user(), method, path).expect(403);
    });

    it.each(mutating)('s hlavičkou jinou než 1: %s %s vrací 403', async (method, path) => {
      await call(await user(), method, path)
        .set('X-Portal-Request', 'true')
        .expect(403);
    });

    it.each(mutating)(
      's X-Portal-Request: 1 projde kontrolou: %s %s není 403',
      async (method, path) => {
        const res = await call(await user(), method, path).set('X-Portal-Request', '1');

        expect(res.status).not.toBe(403);
      },
    );

    it('GET bez hlavičky projde', async () => {
      await (await user()).get('/api/me').expect(200);
    });
  });

  describe('hosty prototypů se přihlášení netýkají', () => {
    const onPrototype = (path: string) =>
      request(t.url).get(path).set('Host', prototypeHost).redirects(0);

    it('GET / na hostu prototypu nepřesměruje na přihlášení ani nevrátí 401', async () => {
      const res = await onPrototype('/');

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(302);
    });

    it('API portálu na hostu prototypu neexistuje, ani se session cookie', async () => {
      const cookie = findSetCookie(
        await t
          .portal()
          .get('/auth/dev-login?login=jnovak&name=Jan&email=j%40example.com')
          .redirects(0),
        SESSION_COOKIE,
      )!.value;

      await onPrototype('/api/me').expect(404);
      await onPrototype('/api/me').set('Cookie', `${SESSION_COOKIE}=${cookie}`).expect(404);
    });

    it('dev-login ani sestavený FE se na hostu prototypu neservírují', async () => {
      const login = await onPrototype(
        '/auth/dev-login?login=jnovak&name=Jan&email=j%40example.com',
      );
      expect(login.status).toBe(404);
      expect(findSetCookie(login, SESSION_COOKIE)).toBeUndefined();

      const asset = await onPrototype(dist.asset.path);
      expect(asset.status).toBe(404);
      expect(asset.text).not.toBe(dist.asset.body);
    });
  });

  it('portál se pozná i s portem v Host (lokálně :3000)', async () => {
    const res = await request(t.url)
      .get('/')
      .set('Host', `${portalHost}:3000`)
      .redirects(0)
      .expect(302);

    expect(locationOf(res)).toBe('/auth/login');
  });
});
