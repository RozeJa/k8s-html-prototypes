import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { PrismaClient } from '../generated/prisma/client';
import { checkUnavailable, type CheckError } from './check-error';

const DNS_LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** S3, also when a concurrent upload takes the subdomain after the check (unique index). */
export const subdomainTaken = (): CheckError => ({
  rule: 'S3',
  file: null,
  message: 'Subdoména je obsazená.',
});

/** Rules S1-S3 of SVC-01 for a new prototype. */
@Injectable()
export class SubdomainChecker {
  private readonly logger = new Logger(SubdomainChecker.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaClient,
  ) {}

  /**
   * Every violated rule at once, `[]` when the subdomain is free.
   * Throws `ServiceUnavailableException` when the database cannot be read (SVC-01, docs/api.md 503).
   */
  async check(subdomain: string): Promise<CheckError[]> {
    // S2 and S3 compare against valid labels only, an invalid one cannot be reserved or taken.
    if (!DNS_LABEL.test(subdomain))
      return [
        {
          rule: 'S1',
          file: null,
          message: 'Subdoména smí obsahovat jen malá písmena, číslice a pomlčku.',
        },
      ];

    const errors: CheckError[] = [];
    if (this.isReserved(subdomain))
      errors.push({ rule: 'S2', file: null, message: `Subdoména ${subdomain} je rezervovaná.` });
    if (await this.isTaken(subdomain)) errors.push(subdomainTaken());
    return errors;
  }

  private isReserved(subdomain: string): boolean {
    const { reservedSubdomains, prototypeDomain, portalHost } = this.config;
    return (
      reservedSubdomains.includes(subdomain) ||
      `${subdomain}.${prototypeDomain}`.toLowerCase() === portalHost.toLowerCase()
    );
  }

  private async isTaken(subdomain: string): Promise<boolean> {
    try {
      const active = await this.prisma.prototype.findFirst({
        where: { subdomain, state: 'AKTIVNI' },
        select: { id: true },
      });
      return active !== null;
    } catch (error) {
      this.logger.error('Subdomain check could not read the database', error);
      throw checkUnavailable();
    }
  }
}
