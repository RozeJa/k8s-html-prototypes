import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { EncryptJWT, jwtDecrypt, type JWTPayload } from 'jose';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { requestOrigin, type SessionUser } from './request';

const SESSION_SECONDS = 8 * 60 * 60;
const LOGIN_SECONDS = 10 * 60;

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

/** Encrypted cookies (JWE, dir + A256GCM) keyed by SESSION_SECRET; nothing is stored server-side. */
@Injectable()
export class SessionService {
  private readonly key: Uint8Array;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.key = createHash('sha256').update(config.sessionSecret).digest();
  }

  readUser(req: Request): Promise<SessionUser | null> {
    return this.read(req, 'session', ({ login, name, email }) =>
      typeof login === 'string' && typeof name === 'string' && typeof email === 'string'
        ? { login, name, email }
        : null,
    );
  }

  async writeUser(req: Request, res: Response, user: SessionUser): Promise<void> {
    await this.write(req, res, 'session', { ...user }, SESSION_SECONDS);
  }

  readLogin(req: Request): Promise<LoginTransaction | null> {
    return this.read(req, 'login', ({ state, nonce, verifier }) =>
      typeof state === 'string' && typeof nonce === 'string' && typeof verifier === 'string'
        ? { state, nonce, verifier }
        : null,
    );
  }

  async writeLogin(req: Request, res: Response, transaction: LoginTransaction): Promise<void> {
    await this.write(req, res, 'login', { ...transaction }, LOGIN_SECONDS);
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
    const { secure } = requestOrigin(req);
    const base = COOKIE_BASE[purpose];
    return {
      name: secure ? `__Host-${base}` : base,
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure },
    };
  }
}
