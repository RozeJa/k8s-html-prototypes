import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { MeController } from './me.controller';
import { OidcService } from './oidc.service';
import { PortalGate } from './portal-gate';
import { SessionService } from './session.service';

@Module({
  controllers: [AuthController, MeController],
  providers: [OidcService, SessionService, PortalGate],
  exports: [PortalGate],
})
export class AuthModule {}
