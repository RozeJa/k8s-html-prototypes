import { createServer, request as httpRequest, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AppConfig } from '../../src/config/config';
import { loadConfig } from '../../src/config/config';
import { FaultService } from '../../src/faults/fault.service';
import { StorageService } from '../../src/storage/storage.service';
import { testEnv } from './env';

export interface S3Stub {
  endpoint: string;
  close(): Promise<void>;
}

/**
 * An HTTP server standing in for S3 where Garage cannot show the behaviour (silence, per-key
 * delete errors). Without `handler` it accepts requests and never answers.
 */
export async function startS3Stub(handler: RequestListener = () => undefined): Promise<S3Stub> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    endpoint: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** A `StorageService` of the test environment with `s3` overridden, `onApplicationShutdown` after use. */
export function storageWith(s3: Partial<AppConfig['s3']>): StorageService {
  const config = loadConfig(process.env);
  return new StorageService({ ...config, s3: { ...config.s3, ...s3 } }, new FaultService());
}

export interface S3Proxy extends S3Stub {
  /** Batch delete requests (`POST /?delete`) answered so far, forwarded or failed. */
  batchDeletes: number;
  /** Batch deletes from the `n`th on (1-based) fail with 500 until `heal`. */
  failBatchDeletesFrom(n: number): void;
  heal(): void;
}

/**
 * Forwards everything to the Garage of the tests, except batch deletes it is told to fail, so a
 * failure can hit the middle of a deletion. The signature stays valid, the Host header is kept.
 */
export async function startS3Proxy(): Promise<S3Proxy> {
  const garage = new URL(testEnv.S3_ENDPOINT);
  let failFrom = Infinity;
  const proxy = {
    batchDeletes: 0,
    failBatchDeletesFrom: (n: number) => (failFrom = n),
    heal: () => (failFrom = Infinity),
  };
  const stub = await startS3Stub((req, res) => {
    if (req.method === 'POST' && /[?&]delete(=|&|$)/.test(req.url ?? '')) {
      proxy.batchDeletes++;
      if (proxy.batchDeletes >= failFrom) {
        req.resume();
        res
          .writeHead(500, { 'Content-Type': 'application/xml' })
          .end(
            '<?xml version="1.0"?><Error><Code>InternalError</Code><Message>b09a</Message></Error>',
          );
        return;
      }
    }
    const upstream = httpRequest(
      {
        hostname: garage.hostname,
        port: garage.port,
        method: req.method,
        path: req.url,
        headers: req.headers,
      },
      (up) => {
        res.writeHead(up.statusCode!, up.headers);
        up.pipe(res);
      },
    );
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
  });
  return Object.assign(proxy, stub);
}
