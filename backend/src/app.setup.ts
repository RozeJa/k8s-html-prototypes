import type { NestExpressApplication } from '@nestjs/platform-express';

/** Application-wide setup shared by main.ts and the test harness, so tests run the same app. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  return app;
}
