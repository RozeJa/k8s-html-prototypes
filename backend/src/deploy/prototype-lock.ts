import {
  type BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Client } from 'pg';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { describeError, oneLine } from '../notifications/notification';

const CONNECT_TIMEOUT_MS = 5000;
const KEEPALIVE_DELAY_MS = 10_000;
const CONNECTION_CHECK_MS = 1000;

/** A change cannot run now: the database, the lock or the process is not ready for it. */
export const changeUnavailable = () =>
  new ServiceUnavailableException({ message: 'Změnu teď nelze provést, zkuste to znovu.' });

/**
 * Changes of one prototype run one after another, also across pods (Q-B08-1). A session advisory
 * lock on a connection of its own: a waiting change holds no connection of the Prisma pool, and the
 * change itself commits through the pool, so the subdomain serves the new state while it is tested.
 */
@Injectable()
export class PrototypeLock implements BeforeApplicationShutdown {
  private readonly logger = new Logger(PrototypeLock.name);
  /** Lock connections of this process, bounded so that waiting changes cannot use up Postgres. */
  private pending = 0;
  private closing = false;
  /** Cancels the waits for a lock. */
  private readonly waits = new Set<() => void>();
  private readonly running = new Set<Promise<unknown>>();

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /**
   * Runs `fn` once no other change of the prototype runs. 503 when the lock cannot be taken in time,
   * too many changes are pending or the process is shutting down. Nothing runs once `signal` aborts.
   */
  async run<T>(prototypeId: string, signal: AbortSignal, fn: () => Promise<T>): Promise<T> {
    if (this.closing || this.pending >= this.config.maxPendingChanges) throw changeUnavailable();
    this.pending++;
    const client = new Client({
      connectionString: this.config.databaseUrl,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      keepAlive: true,
      keepAliveInitialDelayMillis: KEEPALIVE_DELAY_MS,
      lock_timeout: this.config.changeLockTimeoutMs,
    });
    // An unhandled 'error' of a pg client ends the process; losing the lock only loses the ordering.
    client.on('error', (e) =>
      this.logger.error(oneLine(`Lock of ${prototypeId} lost: ${describeError(e, [])}`)),
    );
    try {
      await this.acquire(client, prototypeId, signal);
      // Checked right before the start, so no change starts after the shutdown has collected them.
      if (signal.aborted || this.closing) {
        this.logger.warn(`Change of ${prototypeId} dropped, the client left or the process stops`);
        throw changeUnavailable();
      }
      const change = fn();
      this.running.add(change);
      try {
        return await change;
      } finally {
        this.running.delete(change);
      }
    } finally {
      this.pending--;
      // Closing the session releases the lock. Not awaited: a dead network must not hold the response.
      client.end().catch(() => undefined);
    }
  }

  /** Stops taking changes, ends the waiting ones and lets the running ones finish. */
  async beforeApplicationShutdown(): Promise<void> {
    this.closing = true;
    for (const cancel of this.waits) cancel();
    if (this.running.size) this.logger.log(`Finishing ${this.running.size} running changes`);
    await Promise.allSettled(this.running);
  }

  /**
   * A waiting backend notices a closed connection only with this check (Postgres 14+), otherwise
   * a cancelled wait keeps its connection until the lock is granted or times out.
   */
  private async watchClient(client: Client): Promise<void> {
    try {
      await client.query(`SET client_connection_check_interval = ${CONNECTION_CHECK_MS}`);
    } catch (e) {
      this.logger.warn(oneLine(`client_connection_check_interval: ${describeError(e, [])}`));
    }
  }

  private async acquire(client: Client, prototypeId: string, signal: AbortSignal): Promise<void> {
    // pg drops the socket of a client ended during a query, which ends the wait at once.
    const cancel = () => void client.end().catch(() => undefined);
    signal.addEventListener('abort', cancel);
    this.waits.add(cancel);
    try {
      if (signal.aborted) throw new Error('Client left');
      await client.connect();
      await this.watchClient(client);
      await client.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [prototypeId]);
    } catch (e) {
      const text = oneLine(`Lock of ${prototypeId}: ${describeError(e, [])}`);
      if (signal.aborted || this.closing) this.logger.warn(`${text} (wait cancelled)`);
      else this.logger.error(text);
      throw changeUnavailable();
    } finally {
      signal.removeEventListener('abort', cancel);
      this.waits.delete(cancel);
    }
  }
}
