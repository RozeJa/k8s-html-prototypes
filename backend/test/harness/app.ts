import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import type { AppConfig } from '../../src/config/config';
import { APP_CONFIG } from '../../src/config/config.module';
import { portalHost, resolveUser, type TestUser, type TestUserLogin } from './auth';

export interface TestApp {
  app: NestExpressApplication;
  /** Base URL of the real HTTP server, e.g. `http://127.0.0.1:41234`. */
  url: string;
  /** Agent sending `Host: PORTAL_HOST`, without a session. */
  portal(): TestAgent;
  /** Agent sending `Host: PORTAL_HOST` with a session of `user` from `/auth/dev-login`. */
  loginAs(user?: TestUser | TestUserLogin): Promise<TestAgent>;
  close(): Promise<void>;
}

/**
 * Listens on a random port and points the availability check at it, because the check sends
 * real HTTP requests and the port is known only after `listen`.
 */
export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<TestApp> {
  const moduleRef = await customize(Test.createTestingModule({ imports: [AppModule] })).compile();
  const app = configureApp(
    moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error', 'warn'] }),
  );
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  app.get<AppConfig>(APP_CONFIG).availabilityCheckBaseUrl = url;

  const portal = () => request.agent(url).host(portalHost);
  const loginAs = async (user: TestUser | TestUserLogin = 'jnovak') => {
    const agent = portal();
    await agent
      .get('/auth/dev-login')
      .query({ ...resolveUser(user) })
      .redirects(0)
      .expect(302);
    return agent;
  };
  return { app, url, portal, loginAs, close: () => app.close() };
}
