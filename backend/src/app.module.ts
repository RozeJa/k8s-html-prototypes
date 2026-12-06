import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ConfigModule } from './config/config.module';
import { HealthController } from './health/health.controller';
import { SiteMiddleware } from './site/site.middleware';

@Module({
  imports: [ConfigModule, AuthModule],
  controllers: [HealthController],
  providers: [SiteMiddleware],
})
export class AppModule {}
