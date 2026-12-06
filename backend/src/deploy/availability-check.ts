import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { describeError, oneLine } from '../notifications/notification';

/** `detail` goes to the step, `error` is the sentence for the user and the history. */
export type Availability =
  { ok: true; detail: string } | { ok: false; detail: string; error: string };

/** SVC-05: `GET /` of the prototype the way a visitor gets it. */
@Injectable()
export class AvailabilityCheck {
  private readonly logger = new Logger(AvailabilityCheck.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /**
   * Available when the answer is 200 with the body of the version's `index.html`, given as its
   * SHA-256 so that the caller never holds the file. The configuration is read on every call.
   */
  async check(subdomain: string, expectedIndexSha256: string): Promise<Availability> {
    const { prototypeDomain, availabilityCheckBaseUrl: base, availabilityTimeoutMs } = this.config;
    const host = `${subdomain}.${prototypeDomain}`;
    const url = new URL('/', base ?? `https://${host}`);
    const signal = AbortSignal.timeout(availabilityTimeoutMs);
    try {
      const { status, sha256 } = await get(url, host, signal);
      if (status !== 200)
        return {
          ok: false,
          detail: `HTTP ${status}`,
          error: `Prototyp na subdoméně neodpověděl (HTTP ${status}).`,
        };
      if (sha256 !== expectedIndexSha256)
        return {
          ok: false,
          detail: 'HTTP 200, jiný obsah než index.html verze',
          error: 'Prototyp na subdoméně vrátil jiný obsah, než má index.html nasazované verze.',
        };
      return { ok: true, detail: 'HTTP 200' };
    } catch (e) {
      this.logger.warn(
        oneLine(`Availability check of ${url.href} (${host}): ${describeError(e, [])}`),
      );
      if (signal.aborted)
        return {
          ok: false,
          detail: `Bez odpovědi do ${availabilityTimeoutMs} ms`,
          error: `Prototyp na subdoméně neodpověděl do ${availabilityTimeoutMs} ms.`,
        };
      return {
        ok: false,
        detail: 'Spojení se nepodařilo navázat',
        error: 'Prototyp na subdoméně není dostupný, spojení se nepodařilo navázat.',
      };
    }
  }
}

/**
 * node:http rather than fetch, which does not let the Host header differ from the URL. The body is
 * hashed as it arrives; the signal bounds the whole exchange.
 */
async function get(
  url: URL,
  host: string,
  signal: AbortSignal,
): Promise<{ status: number; sha256: string }> {
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const res = await new Promise<IncomingMessage>((resolve, reject) => {
    // No keep-alive agent, an idle socket would hold the app open after the check.
    const req = request(url, { headers: { host }, agent: false, signal }, resolve);
    req.on('error', reject);
    req.end();
  });
  const hash = createHash('sha256');
  for await (const chunk of res) hash.update(chunk as Buffer);
  return { status: res.statusCode ?? 0, sha256: hash.digest('hex') };
}
