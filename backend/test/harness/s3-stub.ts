import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AppConfig } from '../../src/config/config';
import { loadConfig } from '../../src/config/config';
import { FaultService } from '../../src/faults/fault.service';
import { StorageService } from '../../src/storage/storage.service';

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

/** A `StorageService` of the test environment with `s3` overridden, `onModuleDestroy` after use. */
export function storageWith(s3: Partial<AppConfig['s3']>): StorageService {
  const config = loadConfig(process.env);
  return new StorageService({ ...config, s3: { ...config.s3, ...s3 } }, new FaultService());
}
