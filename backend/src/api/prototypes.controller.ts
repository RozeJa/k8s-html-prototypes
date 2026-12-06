import { Controller, Get, Inject, Param } from '@nestjs/common';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { PrismaClient } from '../generated/prisma/client';
import {
  byCodePoint,
  historyEntryItem,
  newestFirst,
  prototypeNotFound,
  prototypeUrl,
} from './api.mappers';
import type { PrototypeDetail, PrototypeListItem } from './api.types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('api/prototypes')
export class PrototypesController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaClient,
  ) {}

  @Get()
  async list(): Promise<PrototypeListItem[]> {
    const prototypes = await this.prisma.prototype.findMany({
      where: { state: 'AKTIVNI' },
      include: { currentVersion: true },
    });
    return prototypes
      .sort((a, b) => byCodePoint(a.subdomain, b.subdomain))
      .map(({ id, subdomain, currentVersion: v }) => ({
        id,
        subdomain,
        url: prototypeUrl(subdomain, this.config.prototypeDomain),
        currentVersion: v && {
          number: v.number,
          uploadedBy: v.uploadedBy,
          uploadedAt: v.uploadedAt.toISOString(),
        },
      }));
  }

  @Get(':id')
  async detail(@Param('id') id: string): Promise<PrototypeDetail> {
    // Postgres rejects a malformed uuid with an error, the client only needs to know it is not there.
    if (!UUID.test(id)) throw prototypeNotFound();
    const p = await this.prisma.prototype.findFirst({
      where: { id, state: 'AKTIVNI' },
      include: {
        versions: { orderBy: { number: 'desc' } },
        history: { orderBy: newestFirst },
      },
    });
    if (!p) throw prototypeNotFound();
    const current = p.versions.find((v) => v.id === p.currentVersionId);
    return {
      id: p.id,
      subdomain: p.subdomain,
      url: prototypeUrl(p.subdomain, this.config.prototypeDomain),
      createdBy: p.createdBy,
      createdAt: p.createdAt.toISOString(),
      currentVersionNumber: current?.number ?? null,
      versions: p.versions.map((v) => ({
        number: v.number,
        uploadedBy: v.uploadedBy,
        uploadedAt: v.uploadedAt.toISOString(),
        description: v.description,
        // Archives are capped by MAX_ARCHIVE_BYTES, far below Number.MAX_SAFE_INTEGER.
        sizeBytes: Number(v.sizeBytes),
        fileCount: v.fileCount,
        current: v === current,
      })),
      history: p.history.map(historyEntryItem),
    };
  }
}
