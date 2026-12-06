import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { EncryptJWT, jwtDecrypt, type JWTPayload } from 'jose';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { requestOrigin, type SessionUser } from './request';
import { safeReturnTo } from './return-to';

const SESSION_SECONDS = 8 * 60 * 60;
const LOGIN_SECONDS = 10 * 60;
/** Logins started in other tabs that may still complete. */
const MAX_PENDING_LOGINS = 3;
/** Keeps the session cookie under about 3 kB, browsers drop cookies over 4 kB. */
const MAX_ID_TOKEN_LENGTH = 2000;

/** Cookie purpose, also the token audience, so a login cookie never passes as a session. */
type Purpose = 'session' | 'login';

const COOKIE_BASE: Record<Purpose, string> = {
  session: 'portal_session',
  login: 'portal_login',
};

/** What `/auth/login` must remember until the callback. */
export interface LoginTransaction {
  state: string;
  nonce: string;
  verifier: string;
}

/** A started login with the portal path to return to afterwards. */
export type PendingLogin = LoginTransaction & { returnTo: string };

/** Encrypted cookies (JWE, dir + A256GCM) keyed by SESSION_SECRET; nothing is stored server-side. */
@Injectable()
export class SessionService {
  private readonly key: Uint8Array;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.key = createHash('sha256').update(config.sessionSecret).digest();
  }

  readUser(req: Request): Promise<SessionUser | null> {
    return this.read(req, 'session', ({ login, name, email }) =>
      typeof login === 'string' && typeof name === 'string' && typeof email === 'string'
        ? { login, name, email }
        : null,
    );
  }

  /** The ID token lets the IdP log out without asking; a too large one is not kept. */
  async writeUser(req: Request, res: Response, user: SessionUser, idToken?: string): Promise<void> {
    const keep = idToken && idToken.length <= MAX_ID_TOKEN_LENGTH;
    await this.write(req, res, 'session', { ...user, ...(keep && { idToken }) }, SESSION_SECONDS);
  }

  readIdToken(req: Request): Promise<string | null> {
    return this.read(req, 'session', ({ idToken }) =>
      typeof idToken === 'string' ? idToken : null,
    );
  }

  /** Keeps logins started earlier, so a tab that started first can still finish. */
  async addLogin(req: Request, res: Response, transaction: PendingLogin): Promise<void> {
    const pending = [transaction, ...(await this.readLogins(req))].slice(0, MAX_PENDING_LOGINS);
    await this.write(req, res, 'login', { pending }, LOGIN_SECONDS);
  }

  /** Removes and returns the login started with `state`, others stay pending. */
  async takeLogin(req: Request, res: Response, state: string): Promise<PendingLogin | null> {
    const pending = await this.readLogins(req);
    const rest = pending.filter((t) => t.state !== state);
    if (rest.length) await this.write(req, res, 'login', { pending: rest }, LOGIN_SECONDS);
    else this.clear(req, res, 'login');
    return pending.find((t) => t.state === state) ?? null;
  }

  private async readLogins(req: Request): Promise<PendingLogin[]> {
    const isLogin = (t: unknown): t is LoginTransaction =>
      ['state', 'nonce', 'verifier'].every(
        (key) => typeof (t as Record<string, unknown> | null)?.[key] === 'string',
      );
    // A cookie from before returnTo existed, or a tampered one, returns home.
    return (
      (await this.read(req, 'login', ({ pending }) =>
        Array.isArray(pending)
          ? pending
              .filter(isLogin)
              .map((t) => ({ ...t, returnTo: safeReturnTo((t as Partial<PendingLogin>).returnTo) }))
          : null,
      )) ?? []
    );
  }

  clear(req: Request, res: Response, purpose: Purpose): void {
    const { name, options } = this.cookie(req, purpose);
    res.clearCookie(name, options);
  }

  private async read<T>(
    req: Request,
    purpose: Purpose,
    shape: (payload: JWTPayload) => T | null,
  ): Promise<T | null> {
    const token = parseCookie(req.get('cookie') ?? '')[this.cookie(req, purpose).name];
    if (!token) return null;
    try {
      const { payload } = await jwtDecrypt(token, this.key, { audience: purpose });
      return shape(payload);
    } catch {
      return null;
    }
  }

  private async write(
    req: Request,
    res: Response,
    purpose: Purpose,
    payload: JWTPayload,
    seconds: number,
  ): Promise<void> {
    const token = await new EncryptJWT(payload)
      .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .setAudience(purpose)
      .setIssuedAt()
      .setExpirationTime(`${seconds}s`)
      .encrypt(this.key);
    const { name, options } = this.cookie(req, purpose);
    res.cookie(name, token, { ...options, maxAge: seconds * 1000 });
  }

  // Host-only and __Host- on HTTPS: prototypes on sibling subdomains must not set or read it.
  private cookie(req: Request, purpose: Purpose): { name: string; options: CookieOptions } {
    const { secure } = requestOrigin(req, this.config);
    const base = COOKIE_BASE[purpose];
    return {
      name: secure ? `__Host-${base}` : base,
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure },
    };
  }
}
