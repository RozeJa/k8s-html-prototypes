import { testEnv } from './env';

export interface OidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  end_session_endpoint: string;
}

export async function oidcDiscovery(): Promise<OidcDiscovery> {
  const res = await fetch(`${testEnv.OIDC_ISSUER}/.well-known/openid-configuration`);
  if (!res.ok) throw new Error(`Keycloak discovery failed: ${res.status}`);
  return (await res.json()) as OidcDiscovery;
}

/**
 * Does in the local Keycloak what a user does in the browser: opens the authorization URL,
 * submits the login form, and returns where Keycloak redirects back (the app callback).
 */
export async function keycloakLogin(
  authorizationUrl: string,
  username: string,
  password = 'heslo',
): Promise<URL> {
  const jar = new Map<string, string>();
  const save = (res: Response) => {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const eq = pair.indexOf('=');
      jar.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
  };

  const page = await fetch(authorizationUrl, { redirect: 'manual' });
  save(page);
  const html = await page.text();
  if (page.status !== 200) throw new Error(`Keycloak login page: ${page.status} ${html}`);
  const form = /<form[^>]*id="kc-form-login"[^>]*>/.exec(html)?.[0];
  const action = form && /action="([^"]+)"/.exec(form)?.[1];
  if (!action) throw new Error(`Keycloak login form not found: ${html}`);

  const res = await fetch(action.replaceAll('&amp;', '&'), {
    method: 'POST',
    redirect: 'manual',
    headers: {
      cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ username, password }),
  });
  const location = res.headers.get('location');
  if (res.status !== 302 || !location) throw new Error(`Keycloak login failed: ${res.status}`);
  return new URL(location);
}
