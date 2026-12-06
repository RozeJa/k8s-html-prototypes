import { PutObjectCommand } from '@aws-sdk/client-s3';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import { testPrisma } from './db';
import { testBucket, testS3 } from './s3';

export type Files = Record<string, string | Uint8Array>;

// Set explicitly, so serving passes the test whether it takes the type from S3 or from the path.
const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  png: 'image/png',
};

export async function putTyped(key: string, body: string | Uint8Array): Promise<void> {
  const ext = key.split('.').pop()!.toLowerCase();
  await testS3.send(
    new PutObjectCommand({
      Bucket: testBucket,
      Key: key,
      Body: body,
      ContentType: CONTENT_TYPES[ext] ?? 'application/octet-stream',
    }),
  );
}

/** Puts many objects with bounded concurrency. */
export async function putMany(keys: string[], body: (key: string) => string = (k) => k) {
  for (let i = 0; i < keys.length; i += 50)
    await Promise.all(keys.slice(i, i + 50).map((k) => putTyped(k, body(k))));
}

export interface SeedOptions {
  subdomain: string;
  /** Files of versions 1..n, uploaded under `<id>/v<n>/`. */
  versions?: Files[];
  /** Number of the current version, `null` = none. Defaults to the last one. */
  current?: number | null;
  state?: 'AKTIVNI' | 'SMAZANY';
}

/** A prototype created directly in the database and the test bucket, bypassing the API. */
export async function seedPrototype({
  subdomain,
  versions = [],
  current = versions.length || null,
  state = 'AKTIVNI',
}: SeedOptions): Promise<{ id: string }> {
  const { id } = await testPrisma.prototype.create({
    data: {
      subdomain,
      state,
      createdBy: 'jnovak',
      lastVersionNumber: versions.length,
      deletedAt: state === 'SMAZANY' ? new Date() : null,
    },
  });
  let currentVersionId: string | null = null;
  for (const [i, files] of versions.entries()) {
    const number = i + 1;
    const version = await testPrisma.version.create({
      data: {
        prototypeId: id,
        number,
        storagePath: `${id}/v${number}/`,
        sizeBytes: BigInt(Object.values(files).reduce((sum, b) => sum + bytesOf(b).length, 0)),
        fileCount: Object.keys(files).length,
        uploadedBy: 'jnovak',
      },
    });
    if (number === current) currentVersionId = version.id;
    for (const [path, body] of Object.entries(files))
      await putTyped(`${id}/v${number}/${path}`, body);
  }
  if (currentVersionId)
    await testPrisma.prototype.update({ where: { id }, data: { currentVersionId } });
  return { id };
}

export function bytesOf(body: string | Uint8Array): Buffer {
  return typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(body);
}

export interface RawResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
  text: string;
}

/**
 * Sends `path` byte for byte. supertest parses the URL with WHATWG URL, which resolves `..`,
 * `%2e%2e` and `\` before sending, so traversal attempts would never reach the server.
 */
export function rawRequest(
  baseUrl: string,
  host: string,
  path: string,
  method = 'GET',
): Promise<RawResponse> {
  const { hostname, port } = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname, port, path, method, headers: { Host: host } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve({ status: res.statusCode!, headers: res.headers, body, text: body.toString() });
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

/** The rejection of `promise`, failing the test when it resolves. Keeps `cause` inspectable. */
export async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error('expected a rejection');
}

/** `promise`, or a failure when it does not settle within `ms`. */
export async function within<T>(ms: number, promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`nedoběhlo do ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
