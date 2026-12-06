import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export const testBucket = process.env.S3_BUCKET!;

export const testS3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
  },
});

export async function listKeys(prefix = ''): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await testS3.send(
      new ListObjectsV2Command({ Bucket: testBucket, Prefix: prefix, ContinuationToken: token }),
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

export async function emptyTestBucket(): Promise<void> {
  const keys = await listKeys();
  for (let i = 0; i < keys.length; i += 1000) {
    await testS3.send(
      new DeleteObjectsCommand({
        Bucket: testBucket,
        Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })) },
      }),
    );
  }
}
