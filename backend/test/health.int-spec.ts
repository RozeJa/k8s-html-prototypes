import request from 'supertest';
import { createTestApp, type TestApp } from './harness';

describe('GET /healthz', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  // Kubernetes probes hit the pod IP, so the Host header can be anything.
  it.each([
    'portal.proto.localhost',
    'demo.proto.localhost',
    '10.0.0.12:3000',
    'neznamy.example.com',
  ])('B01-AK2: odpoví 200 pro Host %s', async (host) => {
    await request(t.url).get('/healthz').set('Host', host).expect(200);
  });

  it('neprozrazuje framework hlavičkou X-Powered-By', async () => {
    const res = await request(t.url).get('/healthz').expect(200);

    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
