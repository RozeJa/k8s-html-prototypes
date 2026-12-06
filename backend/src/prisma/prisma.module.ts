import { Global, Module } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/client';
import { PrismaService } from './prisma.service';

/** Services inject `PrismaClient`, tests construct them with their own client. */
@Global()
@Module({
  providers: [PrismaService, { provide: PrismaClient, useExisting: PrismaService }],
  exports: [PrismaService, PrismaClient],
})
export class PrismaModule {}
