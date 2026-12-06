import { Module } from '@nestjs/common';
import { ApiModule } from './api/api.module';
import { AuthModule } from './auth/auth.module';
import { ChecksModule } from './checks/checks.module';
import { ConfigModule } from './config/config.module';
import { DeployModule } from './deploy/deploy.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { PrototypeSite } from './site/prototype-site';
import { SiteMiddleware } from './site/site.middleware';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    ChecksModule,
    StorageModule,
    ApiModule,
    DeployModule,
  ],
  controllers: [HealthController],
  providers: [SiteMiddleware, PrototypeSite],
})
export class AppModule {}
