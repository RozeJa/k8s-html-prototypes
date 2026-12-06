// Overwrites, never defaults: a DATABASE_URL leaking from the shell must not let the harness truncate dev data.
export const testEnv = {
  NODE_ENV: 'test',
  PROTOTYPE_DOMAIN: 'proto.localhost',
  PORTAL_HOST: 'portal.proto.localhost',
  DATABASE_URL: 'postgresql://prototypy:prototypy@localhost:5433/prototypy_test',
  S3_ENDPOINT: 'http://localhost:3900',
  S3_REGION: 'garage',
  S3_BUCKET: 'prototypes-test',
  S3_ACCESS_KEY_ID: 'GK5949f0d9d89ae25032ff0e13',
  S3_SECRET_ACCESS_KEY: '2dde31e736e8f9d7dd09a47b3255806ac74313d5ff9d90830437ca5ce5f0a9ec',
  OIDC_ISSUER: 'http://localhost:8080/realms/prototypy',
  OIDC_CLIENT_ID: 'portal',
  OIDC_CLIENT_SECRET: 'portal-dev-secret',
  SESSION_SECRET: 'test-session-secret-at-least-32-characters',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURE: 'false',
  SMTP_FROM: 'portal@proto.localhost',
  SLACK_WEBHOOK_URL: '',
  DEMO_FAULTS: 'false',
  AUTH_DEV_LOGIN: 'true',
};

export function applyTestEnv(): void {
  Object.assign(process.env, testEnv);
}
