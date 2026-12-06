import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AppConfig } from '../config/config';

export interface SessionUser {
  login: string;
  name: string;
  email: string;
}

/** Set by the portal gate on every `/api/*` request. */
export type PortalRequest = Request & { user?: SessionUser };

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<PortalRequest>().user,
);

/**
 * TLS ends in front of the app. Production is always HTTPS, a proxy on the way may rewrite
 * X-Forwarded-Proto to http; elsewhere the header decides. Host keeps the port.
 */
export function requestOrigin(
  req: Request,
  config: Pick<AppConfig, 'nodeEnv'>,
): { secure: boolean; origin: string } {
  const proto = req.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
  const secure = config.nodeEnv === 'production' || proto === 'https';
  return { secure, origin: `${secure ? 'https' : 'http'}://${req.get('host')}` };
}
