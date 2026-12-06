import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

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

/** TLS ends at the Gateway, so the scheme comes from X-Forwarded-Proto. Host keeps the port. */
export function requestOrigin(req: Request): { secure: boolean; origin: string } {
  const proto = req.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
  const secure = proto === 'https';
  return { secure, origin: `${secure ? 'https' : 'http'}://${req.get('host')}` };
}
