import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { contentType } from 'mime-types';
import type { AgentOptions } from 'node:http';
import { extname } from 'node:path/posix';
import { Readable } from 'node:stream';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { FaultService } from '../faults/fault.service';
import { hasForbiddenKeyChar } from './key-chars';
import { InvalidStorageKeyError, StorageDeleteError, StorageWriteError } from './storage.errors';

export interface VersionRef {
  prototypeId: string;
  versionNumber: number;
}

export interface FileToWrite {
  /** Relative to the version root, `/`-separated, e.g. `docs/index.html`. */
  path: string;
  body: Readable | Uint8Array | string;
  /** Byte length of `body`, required for a stream. */
  size?: number;
}

export interface StoredFile {
  body: Readable;
  contentType: string;
  contentLength: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VERSION_KEY = /^v([1-9]\d*)\/(.*)$/;
const DELETE_BATCH = 1000;
/** Concurrent S3 reads of visitors; writes and deletes have their own pool, see `reader`. */
export const READ_MAX_SOCKETS = 200;

/** A relative `/`-separated path that cannot leave the directory it is joined to (NFR-03). */
export function isSafePath(path: string): boolean {
  return (
    path !== '' &&
    !path.includes('\\') &&
    !hasForbiddenKeyChar(path) &&
    path.split('/').every((s) => s !== '' && s !== '.' && s !== '..')
  );
}

function prototypePrefix(prototypeId: string): string {
  if (!UUID.test(prototypeId)) throw new InvalidStorageKeyError(`Neplatné id "${prototypeId}"`);
  return `${prototypeId}/`;
}

/** `<id>/v<n>/`, the prefix every file of the version lives under (also `Version.storagePath`). */
export function versionPrefix(version: VersionRef): string {
  const { prototypeId, versionNumber } = version;
  if (!Number.isInteger(versionNumber) || versionNumber < 1)
    throw new InvalidStorageKeyError(`Neplatné číslo verze ${versionNumber}`);
  return `${prototypePrefix(prototypeId)}v${versionNumber}/`;
}

function fileKey(version: VersionRef, path: string): string {
  if (!isSafePath(path)) throw new InvalidStorageKeyError(`Neplatná cesta "${path}"`);
  return versionPrefix(version) + path;
}

/** By extension, `text/*` with charset; files without a known extension are plain bytes. */
function contentTypeOf(path: string): string {
  const ext = extname(path).slice(1);
  return (ext && contentType(ext)) || 'application/octet-stream';
}

/** The subset of the SDK's `NodeHttpHandlerOptions` used here (a transitive package). */
interface HandlerOptions {
  socketTimeout?: number;
  requestTimeout?: number;
  throwOnRequestTimeout?: boolean;
  httpAgent?: AgentOptions;
}

function createClient(
  config: AppConfig['s3'],
  handler: HandlerOptions,
  maxAttempts?: number,
): S3Client {
  const { endpoint, region, accessKeyId, secretAccessKey, connectionTimeoutMs } = config;
  return new S3Client({
    endpoint,
    region,
    maxAttempts,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    // The aws-chunked wrapper of a streamed body re-emits a body error with no listener attached,
    // which would crash the process. Batch delete still gets its required checksum.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    requestHandler: { connectionTimeout: connectionTimeoutMs, ...handler },
  });
}

@Injectable()
export class StorageService implements OnApplicationShutdown {
  /** Writes and deletes. Idle timeout, a long upload must not hit a total time limit. */
  private readonly s3: S3Client;
  /**
   * Visitor reads, separate so that visitors holding sockets cannot block a deploy. Timeout until
   * the response only, a paused download must not be cut off. No retry, a visitor would wait for
   * every attempt.
   */
  private readonly reader: S3Client;
  private readonly bucket: string;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly faults: FaultService,
  ) {
    const { requestTimeoutMs } = config.s3;
    this.s3 = createClient(config.s3, { socketTimeout: requestTimeoutMs });
    this.reader = createClient(
      config.s3,
      {
        requestTimeout: requestTimeoutMs,
        throwOnRequestTimeout: true,
        httpAgent: { maxSockets: READ_MAX_SOCKETS },
      },
      1,
    );
    this.bucket = config.s3.bucket;
  }

  /** After the HTTP server, like the database client. */
  onApplicationShutdown(): void {
    this.s3.destroy();
    this.reader.destroy();
  }

  /**
   * Streams `files` to `<id>/v<n>/<path>` with Content-Type by extension and returns the keys in
   * write order. Rejects only with `StorageWriteError`.
   */
  async writeFiles(
    version: VersionRef,
    files: Iterable<FileToWrite> | AsyncIterable<FileToWrite>,
  ): Promise<string[]> {
    const written: string[] = [];
    let current: FileToWrite | undefined;
    try {
      versionPrefix(version);
      this.faults.throwIfActive({ kind: 'write', prototypeId: version.prototypeId });
      for await (current of files) {
        const key = fileKey(version, current.path);
        // Before the put: a failed put may still have created the object, SVC-06 must delete it.
        written.push(key);
        await this.put(key, current);
      }
      return written;
    } catch (cause) {
      // An unread or half-read entry would otherwise keep the archive open.
      if (current?.body instanceof Readable) current.body.destroy();
      throw new StorageWriteError(written, { cause });
    }
  }

  private async put(key: string, file: FileToWrite): Promise<void> {
    const { body } = file;
    const abort = new AbortController();
    // The SDK does not notice a failing body stream and would wait for the socket timeout. The
    // listener stays: a late error after S3 has answered would otherwise crash the process.
    const onError = (err: Error) => abort.abort(err);
    if (body instanceof Readable) {
      if (body.destroyed) throw body.errored ?? new Error('Proud souboru je už uzavřený');
      body.on('error', onError);
    }
    try {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentLength: file.size,
          ContentType: contentTypeOf(file.path),
        }),
        { abortSignal: abort.signal },
      );
    } catch (err) {
      throw abort.signal.aborted ? abort.signal.reason : err;
    } finally {
      // S3 may answer before the source ends (more bytes than `size`), the entry must not linger.
      if (body instanceof Readable) body.destroy();
    }
  }

  /** `null` when the object does not exist. */
  async read(version: VersionRef, path: string): Promise<StoredFile | null> {
    const key = fileKey(version, path);
    try {
      const res = await this.reader.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return {
        body: res.Body as Readable,
        contentType: res.ContentType ?? contentTypeOf(path),
        contentLength: res.ContentLength ?? 0,
      };
    } catch (err) {
      if (err instanceof NoSuchKey) return null;
      throw err;
    }
  }

  /** Deletes `keys`, each must lie under `<prototypeId>/v<n>/`. Rejects only with `StorageDeleteError`. */
  async deleteKeys(prototypeId: string, keys: readonly string[]): Promise<void> {
    try {
      const prefix = prototypePrefix(prototypeId);
      for (const key of keys) {
        const match = key.startsWith(prefix) && VERSION_KEY.exec(key.slice(prefix.length));
        if (!match || !isSafePath(match[2]))
          throw new InvalidStorageKeyError(`Klíč "${key}" neleží ve verzi prototypu`);
      }
      this.faults.throwIfActive({ kind: 'delete', prototypeId });
      for (let i = 0; i < keys.length; i += DELETE_BATCH)
        await this.deleteBatch(keys.slice(i, i + DELETE_BATCH));
    } catch (cause) {
      throw new StorageDeleteError({ cause });
    }
  }

  /** Deletes every object under `<prototypeId>/`. Rejects only with `StorageDeleteError`. */
  async deletePrefix(prototypeId: string): Promise<void> {
    try {
      const prefix = prototypePrefix(prototypeId);
      this.faults.throwIfActive({ kind: 'delete', prototypeId });
      let token: string | undefined;
      do {
        const page = await this.s3.send(
          new ListObjectsV2Command({
            Bucket: this.bucket,
            Prefix: prefix,
            ContinuationToken: token,
          }),
        );
        await this.deleteBatch((page.Contents ?? []).map((o) => o.Key!));
        token = page.NextContinuationToken;
      } while (token);
    } catch (cause) {
      throw new StorageDeleteError({ cause });
    }
  }

  private async deleteBatch(keys: string[]): Promise<void> {
    // writeFiles never creates such keys, an object put there by other means must not block SVC-04.
    const batch = keys.filter((key) => !hasForbiddenKeyChar(key));
    for (const Key of keys.filter(hasForbiddenKeyChar))
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key }));
    if (!batch.length) return;
    // A batch delete answers 200 even when single keys fail, those come back in `Errors`.
    const { Errors = [] } = await this.s3.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    if (Errors.length) {
      const [first] = Errors;
      throw new Error(
        `Smazání ${Errors.length} objektů selhalo, např. "${first.Key}": ${first.Code} ${first.Message}`,
      );
    }
  }
}
