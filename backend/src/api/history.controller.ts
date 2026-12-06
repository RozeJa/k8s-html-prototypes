import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/client';
import { byCodePoint, historyEntryItem, newestFirst } from './api.mappers';
import type { HistoryResponse } from './api.types';

const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

const invalid = (name: string) =>
  new BadRequestException({
    message: `Parametr ${name} musí být datum a čas ve formátu ISO 8601 s časovou zónou.`,
  });

/** Empty means no filter, like the FE mock. A repeated parameter arrives as an array. */
function single(name: string, value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string')
    throw new BadRequestException({ message: `Parametr ${name} smí být uveden jen jednou.` });
  return value;
}

/** Only a full date and time with a zone: without one the month would depend on the server zone. */
function instant(name: string, value: unknown): Date | undefined {
  const text = single(name, value);
  if (text === undefined) return undefined;
  const m = ISO_INSTANT.exec(text);
  if (!m) throw invalid(name);
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  // Date silently rolls over 2026-11-31 to 1 December and accepts 24:00, a round trip catches it.
  // setUTCFullYear, because Date.UTC reads years 0-99 as 1900-1999.
  const fields = new Date(0);
  fields.setUTCFullYear(y, mo - 1, d);
  fields.setUTCHours(h, mi, s);
  const exact = [y, mo - 1, d, h, mi, s];
  const actual = [
    fields.getUTCFullYear(),
    fields.getUTCMonth(),
    fields.getUTCDate(),
    fields.getUTCHours(),
    fields.getUTCMinutes(),
    fields.getUTCSeconds(),
  ];
  if (actual.some((v, i) => v !== exact[i])) throw invalid(name);
  return new Date(text);
}

@Controller('api/history')
export class HistoryController {
  constructor(private readonly prisma: PrismaClient) {}

  @Get()
  async list(
    @Query('subdomain') subdomainParam: unknown,
    @Query('from') fromParam: unknown,
    @Query('to') toParam: unknown,
  ): Promise<HistoryResponse> {
    const subdomain = single('subdomain', subdomainParam);
    const from = instant('from', fromParam);
    const to = instant('to', toParam);
    const entries = await this.prisma.historyEntry.findMany({
      where: { subdomain, time: { gte: from, lt: to } },
      orderBy: newestFirst,
    });
    return {
      entries: entries.map(historyEntryItem),
      summary: {
        total: entries.length,
        failed: entries.filter((e) => e.outcome === 'NEUSPECH').length,
      },
    };
  }

  @Get('subdomains')
  async subdomains(): Promise<string[]> {
    // Prisma does `distinct` in memory over the whole table, groupBy is done by the database.
    const rows = await this.prisma.historyEntry.groupBy({ by: ['subdomain'] });
    return rows.map((r) => r.subdomain).sort(byCodePoint);
  }
}
