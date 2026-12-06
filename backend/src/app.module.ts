import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ChecksModule } from './checks/checks.module';
import { ConfigModule } from './config/config.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { SiteMiddleware } from './site/site.middleware';

@Module({
  imports: [ConfigModule, PrismaModule, AuthModule, ChecksModule],
  controllers: [HealthController],
  providers: [SiteMiddleware],
})
export class AppModule {}
