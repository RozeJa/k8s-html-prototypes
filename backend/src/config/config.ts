import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  prototypeDomain: string;
  /** Default `portal.<prototypeDomain>`. */
  portalHost: string;
  databaseUrl: string;
  s3: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    connectionTimeoutMs: number;
    /** How long S3 may stay silent before a request fails, so a dead S3 cannot hang a deploy. */
    requestTimeoutMs: number;
  };
  /**
   * Deadline of a whole HTTP request including the upload, 0 = none. Node's default of 300 s would
   * cut a 1 GB archive off on a slow line.
   */
  uploadRequestTimeoutMs: number;
  /** Inactivity after which a prototype response is cut off, a stalled visitor holds an S3 read. */
  servingIdleTimeoutMs: number;
  oidc: { issuer: string; clientId: string; clientSecret: string };
  sessionSecret: string;
  /** `host: null` = e-mails are only logged. */
  smtp: {
    host: string | null;
    port: number;
    secure: boolean;
    user: string | null;
    password: string | null;
    from: string | null;
  };
  /** `null` = Slack messages are only logged. */
  slackWebhookUrl: string | null;
  /** Bounds each e-mail and Slack call, the deploy waits for them synchronously. */
  notificationTimeoutMs: number;
  reservedSubdomains: string[];
  allowedExtensions: string[];
  maxArchiveBytes: number;
  /** Bounds the memory for the central directory, an archive with more entries fails K2. */
  maxArchiveEntries: number;
  availabilityCheckBaseUrl: string | null;
  availabilityTimeoutMs: number;
  /** Changes waiting for or holding a prototype lock in this process, each on its own connection. */
  maxPendingChanges: number;
  /** How long a change waits for the lock of its prototype, 0 = no limit. */
  changeLockTimeoutMs: number;
  /** Where an uploaded archive is stored until its request ends, absolute. */
  tmpDir: string;
  demoFaults: boolean;
  authDevLogin: boolean;
  /** Absolute path to the `vite build` output, `null` = the portal serves no frontend. */
  frontendDistDir: string | null;
}

const DEFAULT_RESERVED_SUBDOMAINS = 'www portal api admin mail';
const DEFAULT_ALLOWED_EXTENSIONS =
  'html htm css js mjs json map txt xml webmanifest png jpg jpeg gif svg webp avif ico woff woff2 ttf otf mp4 webm mp3 pdf';
const MIN_SESSION_SECRET_LENGTH = 32;
const MIN_REQUEST_TIMEOUT_MS = 60_000;

/** Reads and validates the environment, throws an error naming every missing or invalid variable. */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const errors: string[] = [];

  // An empty value counts as unset, .env.example has empty lines.
  const optional = (name: string): string | null => env[name]?.trim() || null;
  const required = (name: string): string => {
    const value = optional(name);
    if (value === null) errors.push(`${name} is required`);
    return value ?? '';
  };
  const int = (name: string, fallback: number): number => {
    const value = optional(name);
    if (value === null) return fallback;
    if (!/^\d+$/.test(value)) {
      errors.push(`${name} must be a non-negative integer, got "${value}"`);
      return fallback;
    }
    return Number(value);
  };
  const bool = (name: string): boolean => {
    const value = optional(name);
    if (value === null || value === 'false') return false;
    if (value === 'true') return true;
    errors.push(`${name} must be true or false, got "${value}"`);
    return false;
  };
  // Lower case, because subdomains and extensions are compared case-insensitively (K4, NFR-07).
  const list = (name: string, fallback: string): string[] =>
    (optional(name) ?? fallback).toLowerCase().split(/\s+/).filter(Boolean);

  const prototypeDomain = required('PROTOTYPE_DOMAIN');
  const smtpSecure = bool('SMTP_SECURE');
  const frontendDistDir = optional('FRONTEND_DIST_DIR');
  const config: AppConfig = {
    nodeEnv: optional('NODE_ENV') ?? 'development',
    port: int('PORT', 3000),
    prototypeDomain,
    portalHost: optional('PORTAL_HOST') ?? `portal.${prototypeDomain}`,
    databaseUrl: required('DATABASE_URL'),
    s3: {
      endpoint: required('S3_ENDPOINT'),
      region: optional('S3_REGION') ?? 'garage',
      bucket: required('S3_BUCKET'),
      accessKeyId: required('S3_ACCESS_KEY_ID'),
      secretAccessKey: required('S3_SECRET_ACCESS_KEY'),
      connectionTimeoutMs: int('S3_CONNECTION_TIMEOUT_MS', 5000),
      requestTimeoutMs: int('S3_REQUEST_TIMEOUT_MS', 30000),
    },
    servingIdleTimeoutMs: int('SERVING_IDLE_TIMEOUT_MS', 60000),
    uploadRequestTimeoutMs: int('UPLOAD_REQUEST_TIMEOUT_MS', 3_600_000),
    oidc: {
      issuer: required('OIDC_ISSUER'),
      clientId: required('OIDC_CLIENT_ID'),
      clientSecret: required('OIDC_CLIENT_SECRET'),
    },
    sessionSecret: required('SESSION_SECRET'),
    smtp: {
      host: optional('SMTP_HOST'),
      port: int('SMTP_PORT', smtpSecure ? 465 : 587),
      secure: smtpSecure,
      user: optional('SMTP_USER'),
      password: optional('SMTP_PASSWORD'),
      from: optional('SMTP_FROM'),
    },
    slackWebhookUrl: optional('SLACK_WEBHOOK_URL'),
    notificationTimeoutMs:
      int('NOTIFICATION_TIMEOUT_MS', 5000) ||
      (errors.push('NOTIFICATION_TIMEOUT_MS must be a positive integer'), 5000),
    reservedSubdomains: list('RESERVED_SUBDOMAINS', DEFAULT_RESERVED_SUBDOMAINS),
    allowedExtensions: list('ALLOWED_EXTENSIONS', DEFAULT_ALLOWED_EXTENSIONS)
      .map((ext) => ext.replace(/^\.+/, ''))
      .filter(Boolean),
    maxArchiveBytes: int('MAX_ARCHIVE_BYTES', 1024 ** 3),
    maxArchiveEntries: int('MAX_ARCHIVE_ENTRIES', 20_000),
    availabilityCheckBaseUrl: optional('AVAILABILITY_CHECK_BASE_URL'),
    availabilityTimeoutMs: int('AVAILABILITY_TIMEOUT_MS', 10000),
    maxPendingChanges:
      int('MAX_PENDING_CHANGES', 10) ||
      (errors.push('MAX_PENDING_CHANGES must be a positive integer'), 10),
    changeLockTimeoutMs: int('CHANGE_LOCK_TIMEOUT_MS', 300_000),
    tmpDir: resolve(optional('TMP_DIR') ?? tmpdir()),
    demoFaults: bool('DEMO_FAULTS'),
    authDevLogin: bool('AUTH_DEV_LOGIN'),
    frontendDistDir: frontendDistDir && resolve(frontendDistDir),
  };

  // Node swaps a request timeout below its headers timeout (60 s) with it, the value would not apply.
  if (config.uploadRequestTimeoutMs > 0 && config.uploadRequestTimeoutMs < MIN_REQUEST_TIMEOUT_MS)
    errors.push(`UPLOAD_REQUEST_TIMEOUT_MS must be 0 or at least ${MIN_REQUEST_TIMEOUT_MS}`);
  if (config.sessionSecret && config.sessionSecret.length < MIN_SESSION_SECRET_LENGTH)
    errors.push(`SESSION_SECRET must have at least ${MIN_SESSION_SECRET_LENGTH} characters`);
  if (config.smtp.host && !config.smtp.from) errors.push('SMTP_FROM is required with SMTP_HOST');
  if (config.frontendDistDir && !existsSync(join(config.frontendDistDir, 'index.html')))
    errors.push(`FRONTEND_DIST_DIR must contain index.html, got "${config.frontendDistDir}"`);
  if (config.authDevLogin && config.nodeEnv === 'production')
    errors.push('AUTH_DEV_LOGIN must not be enabled with NODE_ENV=production');

  if (errors.length) throw new Error(`Invalid configuration:\n- ${errors.join('\n- ')}`);
  return config;
}
