import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Client } from 'pg';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { describeError, oneLine } from '../notifications/notification';

/**
 * Changes of one prototype run one after another, also across pods (Q-B08-1). A session advisory
 * lock on a connection of its own: a waiting change holds no connection of the Prisma pool, and the
 * change itself commits through the pool, so the subdomain serves the new state while it is tested.
 */
@Injectable()
export class PrototypeLock {
  private readonly logger = new Logger(PrototypeLock.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** Runs `fn` once no other change of the prototype runs. 503 when the lock cannot be taken. */
  async run<T>(prototypeId: string, fn: () => Promise<T>): Promise<T> {
    const client = new Client({ connectionString: this.config.databaseUrl });
    // An unhandled 'error' of a pg client ends the process; losing the lock only loses the ordering.
    client.on('error', (e) =>
      this.logger.error(oneLine(`Lock of ${prototypeId} lost: ${describeError(e, [])}`)),
    );
    try {
      try {
        await client.connect();
        await client.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [prototypeId]);
      } catch (e) {
        this.logger.error(oneLine(`Lock of ${prototypeId}: ${describeError(e, [])}`));
        throw new ServiceUnavailableException({
          message: 'Změnu teď nelze provést, zkuste to znovu.',
        });
      }
      return await fn();
    } finally {
      // Closing the session releases the lock.
      await client.end().catch(() => undefined);
    }
  }
}
