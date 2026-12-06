import type { NestExpressApplication } from '@nestjs/platform-express';
import { HttpErrorFilter } from './common/http-error.filter';
import type { AppConfig } from './config/config';
import { APP_CONFIG } from './config/config.module';
import { SiteMiddleware } from './site/site.middleware';

/** Application-wide setup shared by main.ts and the test harness, so tests run the same app. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  app.getHttpServer().requestTimeout = app.get<AppConfig>(APP_CONFIG).uploadRequestTimeoutMs;
  app.useGlobalFilters(new HttpErrorFilter(app.getHttpAdapter()));
  // Registered before init(), so it runs ahead of every controller with the full request path.
  app.use(app.get(SiteMiddleware).use);
  return app;
}
