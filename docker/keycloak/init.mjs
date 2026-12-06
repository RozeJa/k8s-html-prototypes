// Local only: fixed client secret, local redirect URIs and test accounts. Production realm has none of them.
const kc = process.env.KEYCLOAK_URL;
const realm = 'prototypy';
const portalUrl = 'http://portal.proto.localhost:3000';
const clientSecret = process.env.OIDC_CLIENT_SECRET;

const users = [
  { username: 'jnovak', firstName: 'Jan', lastName: 'Novák', email: 'jnovak@example.com' },
  { username: 'pdvorak', firstName: 'Petra', lastName: 'Dvořáková', email: 'pdvorak@example.com' },
  { username: 'mspravce', firstName: 'Martin', lastName: 'Správce', email: 'mspravce@example.com' },
];
const password = 'heslo';

async function adminToken() {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const res = await fetch(`${kc}/realms/master/protocol/openid-connect/token`, {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'password',
          client_id: 'admin-cli',
          username: process.env.KC_ADMIN,
          password: process.env.KC_ADMIN_PASSWORD,
        }),
      });
      if (res.ok) return (await res.json()).access_token;
    } catch {
      // Keycloak is still starting.
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Keycloak admin login failed');
}

const token = await adminToken();

async function call(method, path, body) {
  const res = await fetch(`${kc}/admin/realms/${realm}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 200 ? res.json() : null;
}

const [client] = await call('GET', 'clients?clientId=portal');
await call('PUT', `clients/${client.id}`, {
  ...client,
  secret: clientSecret,
  redirectUris: [`${portalUrl}/auth/callback`],
  webOrigins: [portalUrl],
  attributes: { ...client.attributes, 'post.logout.redirect.uris': `${portalUrl}/*` },
});
console.log('client portal configured');

for (const user of users) {
  const existing = await call('GET', `users?username=${user.username}&exact=true`);
  if (existing.length > 0) continue;
  await call('POST', 'users', {
    ...user,
    enabled: true,
    emailVerified: true,
    credentials: [{ type: 'password', value: password, temporary: false }],
  });
  console.log(`user ${user.username} created`);
}
