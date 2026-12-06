import { Module } from '@nestjs/common';
import { ArchiveChecker } from './archive-checker';
import { SubdomainChecker } from './subdomain-checker';

@Module({
  providers: [ArchiveChecker, SubdomainChecker],
  exports: [ArchiveChecker, SubdomainChecker],
})
export class ChecksModule {}
