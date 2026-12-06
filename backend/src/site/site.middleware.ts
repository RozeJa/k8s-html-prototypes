import { Inject, Injectable } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { PortalGate } from '../auth/portal-gate';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { PrototypeSite } from './prototype-site';
import { resolveSite } from './site';

/** First stop of every request: the portal and prototypes share one server, told apart by Host. */
@Injectable()
export class SiteMiddleware {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly portal: PortalGate,
    private readonly prototypes: PrototypeSite,
  ) {}

  readonly use = (req: Request, res: Response, next: NextFunction): void => {
    // Kubernetes probes call the pod IP, so /healthz answers on any host.
    if (req.path === '/healthz') return next();
    const site = resolveSite(req.get('host'), this.config);
    if (site.kind === 'portal') {
      this.portal.handle(req, res, next).catch(next);
      return;
    }
    if (site.kind === 'prototype') {
      this.prototypes.handle(req, res, site.subdomain).catch(next);
      return;
    }
    // Unknown hosts must never reach portal routes.
    res.sendStatus(404);
  };
}
