import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListBucketsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { hasForbiddenKeyChar } from '../../src/storage/key-chars';
import { TEST_BUCKET_PREFIX, testEnv } from './env';

export const testBucket = testEnv.S3_BUCKET;

export const testS3 = new S3Client({
  endpoint: testEnv.S3_ENDPOINT,
  region: testEnv.S3_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: testEnv.S3_ACCESS_KEY_ID,
    secretAccessKey: testEnv.S3_SECRET_ACCESS_KEY,
  },
});

export async function listKeys(prefix = '', bucket = testBucket): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await testS3.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
    );
    keys.push(...(page.Contents ?? []).map((o) => o.Key!));
    token = page.NextContinuationToken;
  } while (token);
  return keys;
}

export async function putObject(key: string, body: string | Uint8Array): Promise<void> {
  await testS3.send(new PutObjectCommand({ Bucket: testBucket, Key: key, Body: body }));
}

export async function getObjectText(key: string): Promise<string> {
  const res = await testS3.send(new GetObjectCommand({ Bucket: testBucket, Key: key }));
  return res.Body!.transformToString();
}

export async function emptyTestBucket(bucket = testBucket): Promise<void> {
  const all = await listKeys('', bucket);
  // Garage refuses a whole batch naming such a key (MalformedXML), a leftover would break every next test.
  for (const Key of all.filter(hasForbiddenKeyChar))
    await testS3.send(new DeleteObjectCommand({ Bucket: bucket, Key }));
  const keys = all.filter((key) => !hasForbiddenKeyChar(key));
  for (let i = 0; i < keys.length; i += 1000) {
    await testS3.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })) },
      }),
    );
  }
}

export async function createTestBucket(): Promise<void> {
  await testS3.send(new CreateBucketCommand({ Bucket: testBucket }));
}

export async function deleteBucket(bucket: string): Promise<void> {
  await emptyTestBucket(bucket);
  await testS3.send(new DeleteBucketCommand({ Bucket: bucket }));
}

/** Buckets of earlier runs, created before `before`. */
export async function staleTestBuckets(before: Date): Promise<string[]> {
  const { Buckets = [] } = await testS3.send(new ListBucketsCommand({}));
  return Buckets.filter(
    (b) => b.Name?.startsWith(TEST_BUCKET_PREFIX) && b.CreationDate && b.CreationDate < before,
  ).map((b) => b.Name!);
}
