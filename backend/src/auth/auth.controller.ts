import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { OidcService } from './oidc.service';
import { requestOrigin } from './request';
import { safeReturnTo } from './return-to';
import { SessionService } from './session.service';

const LOGIN_FAILED_PAGE =
  '<!doctype html><html lang="cs"><meta charset="utf-8"><title>Přihlášení se nezdařilo</title>' +
  '<p>Přihlášení se nezdařilo. <a href="/auth/login">Zkusit znovu</a></p></html>';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly oidc: OidcService,
    private readonly sessions: SessionService,
  ) {}

  @Get('login')
  async login(
    @Req() req: Request,
    @Res() res: Response,
    @Query('returnTo') returnTo?: unknown,
  ): Promise<void> {
    const login = await this.oidc.startLogin(this.origin(req)).catch((error) => {
      this.logger.error(`OIDC login could not start: ${String(error)}`);
      return null;
    });
    if (!login) {
      res
        .status(503)
        .type('text/plain')
        .send('Přihlašovací služba je nedostupná, zkuste to znovu.');
      return;
    }
    await this.sessions.addLogin(req, res, {
      ...login.transaction,
      returnTo: safeReturnTo(returnTo),
    });
    res.redirect(302, login.url);
  }

  @Get('callback')
  async callback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('state') state?: string,
  ): Promise<void> {
    const transaction = await this.sessions.takeLogin(
      req,
      res,
      typeof state === 'string' ? state : '',
    );
    try {
      // Without the cookie from /auth/login the code may come from someone else's login.
      if (!transaction) throw new Error('no login was started with this state');
      const url = new URL(req.originalUrl, this.origin(req));
      const { user, idToken } = await this.oidc.finishLogin(url, transaction);
      await this.sessions.writeUser(req, res, user, idToken);
    } catch (error) {
      // Back button or another tab after the user is already in: nothing to fix, go home.
      if (!(await this.sessions.readUser(req))) {
        this.logger.warn(`Login callback refused: ${String(error)}`);
        res.status(400).type('html').send(LOGIN_FAILED_PAGE);
        return;
      }
    }
    res.redirect(302, transaction?.returnTo ?? '/');
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ logoutUrl: string | null }> {
    const idToken = await this.sessions.readIdToken(req);
    this.sessions.clear(req, res, 'session');
    return { logoutUrl: await this.oidc.logoutUrl(this.origin(req), idToken) };
  }

  @Get('dev-login')
  async devLogin(
    @Req() req: Request,
    @Res() res: Response,
    @Query('login') login?: string,
    @Query('name') name?: string,
    @Query('email') email?: string,
  ): Promise<void> {
    if (!this.config.authDevLogin) throw new NotFoundException();
    if (typeof login !== 'string' || !login) throw new BadRequestException('Chybí login.');
    await this.sessions.writeUser(req, res, {
      login,
      name: typeof name === 'string' && name ? name : login,
      email: typeof email === 'string' ? email : '',
    });
    res.redirect(302, '/');
  }

  private origin(req: Request): string {
    return requestOrigin(req, this.config).origin;
  }
}
