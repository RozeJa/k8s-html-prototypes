import { Inject, Injectable } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { sendAsset, sendIndex } from '../frontend/frontend';
import type { PortalRequest } from './request';
import { loginPath } from './return-to';
import { SessionService } from './session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ASSETS = '/assets/';

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/**
 * Everything on the portal host except `/auth/*` and `/assets/*` needs a session. Default deny,
 * prefixes compared in lower case, because the Express router matches case-insensitively.
 */
@Injectable()
export class PortalGate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly sessions: SessionService,
  ) {}

  async handle(req: PortalRequest, res: Response, next: NextFunction): Promise<void> {
    const path = req.path.toLowerCase();
    const dist = this.config.frontendDistDir;
    if (path.startsWith(ASSETS)) {
      const asset = req.path.slice(ASSETS.length);
      if (dist && asset) sendAsset(res, dist, asset);
      else res.sendStatus(404);
      return;
    }

    const api = under(path, '/api');
    const free = under(path, '/auth');
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (!free) {
      const user = await this.sessions.readUser(req);
      if (!user) {
        if (api || !read) res.status(401).json({ message: 'Nepřihlášen' });
        else res.redirect(302, loginPath(req.originalUrl));
        return;
      }
      req.user = user;
    }

    // A custom header forces a CORS preflight, which the portal never allows, so prototypes
    // on sibling (same-site) subdomains cannot send changing requests with the user's cookie.
    if (!SAFE_METHODS.has(req.method) && req.get('x-portal-request') !== '1') {
      res.status(403).json({ message: 'Chybí hlavička X-Portal-Request.' });
      return;
    }

    if (!free && !api && read && dist) sendIndex(res, dist);
    else next();
  }
}
