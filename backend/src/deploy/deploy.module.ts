import { Module } from '@nestjs/common';
import { ChecksModule } from '../checks/checks.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { ArchiveUploadInterceptor } from './archive-upload.interceptor';
import { AvailabilityCheck } from './availability-check';
import { DeployOutcome } from './deploy-outcome';
import { DeployController } from './deploy.controller';
import { DeployService } from './deploy.service';
import { PrototypeLock } from './prototype-lock';

@Module({
  imports: [ChecksModule, StorageModule, NotificationsModule],
  controllers: [DeployController],
  providers: [
    DeployService,
    DeployOutcome,
    AvailabilityCheck,
    PrototypeLock,
    ArchiveUploadInterceptor,
  ],
  exports: [DeployService],
})
export class DeployModule {}
