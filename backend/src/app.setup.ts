import type { NestExpressApplication } from '@nestjs/platform-express';
import { SiteMiddleware } from './site/site.middleware';

/** Application-wide setup shared by main.ts and the test harness, so tests run the same app. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  // Registered before init(), so it runs ahead of every controller with the full request path.
  app.use(app.get(SiteMiddleware).use);
  return app;
}
