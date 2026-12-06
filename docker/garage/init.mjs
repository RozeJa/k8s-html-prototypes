// Idempotent setup of the single-node Garage: layout, fixed dev key allowed to create buckets, buckets.
const api = process.env.GARAGE_ADMIN_URL;
const headers = {
  Authorization: `Bearer ${process.env.GARAGE_ADMIN_TOKEN}`,
  'Content-Type': 'application/json',
};
const accessKeyId = process.env.S3_ACCESS_KEY_ID;
const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
const buckets = process.env.BUCKETS.split(' ');

async function call(method, path, body) {
  const res = await fetch(`${api}/v2/${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function waitForGarage() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      return await call('GET', 'GetClusterStatus');
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error('Garage admin API is not reachable');
}

const status = await waitForGarage();
const layout = await call('GET', 'GetClusterLayout');
if (layout.roles.length === 0) {
  const nodeId = status.nodes[0].id;
  await call('POST', 'UpdateClusterLayout', {
    roles: [{ id: nodeId, zone: 'dc1', capacity: 10 * 1024 ** 3, tags: [] }],
  });
  await call('POST', 'ApplyClusterLayout', { version: layout.version + 1 });
  console.log(`layout: node ${nodeId} assigned`);
}

if (!(await call('GET', `GetKeyInfo?id=${accessKeyId}`))) {
  await call('POST', 'ImportKey', { accessKeyId, secretAccessKey, name: 'portal-dev' });
  console.log(`key ${accessKeyId} imported`);
}
// Every integration test run creates and deletes its own bucket.
await call('POST', `UpdateKey?id=${accessKeyId}`, { allow: { createBucket: true } });

for (const name of buckets) {
  const bucket =
    (await call('GET', `GetBucketInfo?globalAlias=${name}`)) ??
    (await call('POST', 'CreateBucket', { globalAlias: name }));
  await call('POST', 'AllowBucketKey', {
    bucketId: bucket.id,
    accessKeyId,
    permissions: { read: true, write: true, owner: true },
  });
  console.log(`bucket ${name} ready`);
}
