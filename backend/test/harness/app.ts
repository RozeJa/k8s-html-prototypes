import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import type { AppConfig } from '../../src/config/config';
import { APP_CONFIG } from '../../src/config/config.module';

export interface TestApp {
  app: NestExpressApplication;
  /** Base URL of the real HTTP server, e.g. `http://127.0.0.1:41234`. */
  url: string;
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
  return { app, url, close: () => app.close() };
}
