import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { AppConfig } from './config/config';
import { APP_CONFIG } from './config/config.module';

async function bootstrap() {
  const app = configureApp(await NestFactory.create<NestExpressApplication>(AppModule));
  // Kubernetes sends SIGTERM on a rolling update; running changes finish within the grace period.
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
  await app.listen(app.get<AppConfig>(APP_CONFIG).port);
}
void bootstrap();
