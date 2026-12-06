import { Module } from '@nestjs/common';
import { FaultsModule } from '../faults/faults.module';
import { StorageService } from './storage.service';

@Module({
  imports: [FaultsModule],
  providers: [StorageService],
  exports: [StorageService, FaultsModule],
})
export class StorageModule {}
