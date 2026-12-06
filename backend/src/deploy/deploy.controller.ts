import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UnsupportedMediaTypeException,
  UseInterceptors,
} from '@nestjs/common';
import type { Request } from 'express';
import type { DeployResult, Simulate } from '../api/api.types';
import { MAX_DESCRIPTION_LENGTH } from '../api/config.controller';
import { CurrentUser, type SessionUser } from '../auth/request';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { ArchiveUploadInterceptor, type UploadRequest } from './archive-upload.interceptor';
import { DeployService } from './deploy.service';
import type { UploadInput } from './deploy.types';

const UPLOAD_SIMULATIONS: readonly Simulate[] = ['NEDOSTUPNOST', 'CHYBA_ZAPISU'];
const RETURN_SIMULATIONS: readonly Simulate[] = ['NEDOSTUPNOST', 'CHYBA_ZAPISU'];
const DELETE_SIMULATIONS: readonly Simulate[] = ['CHYBA_MAZANI'];

const badRequest = (message: string) => new BadRequestException({ message });

/** A form field sent at most once, empty = not sent. A repeated one arrives as an array. */
export function formField(body: unknown, name: string): string | null {
  const value = (body as Record<string, unknown> | undefined)?.[name];
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string') throw badRequest(`Pole ${name} smí být uvedeno jen jednou.`);
  return value;
}

/** Aborted when the client goes away before its response is sent. */
export function clientGone(req: Request): AbortSignal {
  const controller = new AbortController();
  const res = req.res!;
  const abort = () => {
    if (!res.writableFinished) controller.abort();
  };
  if (req.socket.destroyed) abort();
  else res.once('close', abort);
  return controller.signal;
}

/** A body the JSON parser skipped would be ignored and the change run without its parameters. */
function requireJsonBody(req: Request): void {
  const length = req.headers['content-length'];
  const hasBody = req.headers['transfer-encoding'] !== undefined || (!!length && length !== '0');
  if (hasBody && !req.is('application/json'))
    throw new UnsupportedMediaTypeException({
      message: 'Tělo požadavku musí být ve formátu JSON.',
    });
}

/** `simulate` of an action, only with DEMO_FAULTS=true and only the values the action allows. */
export function parseSimulate(
  value: unknown,
  allowed: readonly Simulate[],
  config: Pick<AppConfig, 'demoFaults'>,
): Simulate | null {
  if (value === undefined || value === null || value === '') return null;
  if (!config.demoFaults) throw badRequest('Simulace chyb není v této instalaci zapnutá.');
  if (!allowed.includes(value as Simulate))
    throw badRequest(`Parametr simulate smí mít jen hodnotu ${allowed.join(' nebo ')}.`);
  return value as Simulate;
}

@Controller('api/prototypes')
export class DeployController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly deploy: DeployService,
  ) {}

  @Post()
  @HttpCode(200)
  @UseInterceptors(ArchiveUploadInterceptor)
  create(@Req() req: UploadRequest, @CurrentUser() user: SessionUser): Promise<DeployResult> {
    const input = this.uploadInput(req, user);
    return this.deploy.createPrototype(formField(req.body, 'subdomain') ?? '', input);
  }

  /** A `subdomain` field is ignored, a new version never changes it (FR-04). */
  @Post(':id/versions')
  @HttpCode(200)
  @UseInterceptors(ArchiveUploadInterceptor)
  uploadVersion(
    @Param('id') id: string,
    @Req() req: UploadRequest,
    @CurrentUser() user: SessionUser,
  ): Promise<DeployResult> {
    return this.deploy.uploadVersion(id, this.uploadInput(req, user));
  }

  @Post(':id/current-version')
  @HttpCode(200)
  setCurrentVersion(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: unknown,
    @CurrentUser() user: SessionUser,
  ): Promise<DeployResult> {
    requireJsonBody(req);
    const { versionNumber, simulate } = (body ?? {}) as Record<string, unknown>;
    const input = {
      user,
      simulate: parseSimulate(simulate, RETURN_SIMULATIONS, this.config),
      signal: clientGone(req),
    };
    // A JSON number only, the FE sends the number from the detail. Beyond the safe range JSON
    // numbers are not exact and print as 1e+300.
    if (
      typeof versionNumber !== 'number' ||
      !Number.isSafeInteger(versionNumber) ||
      versionNumber < 1
    )
      throw badRequest('Číslo verze musí být celé číslo od 1.');
    return this.deploy.setCurrentVersion(id, versionNumber, input);
  }

  /** The body is optional, `{}` and none mean no simulation (Q-F04-2). */
  @Delete(':id')
  @HttpCode(200)
  delete(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: unknown,
    @CurrentUser() user: SessionUser,
  ): Promise<DeployResult> {
    requireJsonBody(req);
    const { simulate } = (body ?? {}) as Record<string, unknown>;
    const input = {
      user,
      simulate: parseSimulate(simulate, DELETE_SIMULATIONS, this.config),
      signal: clientGone(req),
    };
    return this.deploy.deletePrototype(id, input);
  }

  private uploadInput(req: UploadRequest, user: SessionUser): UploadInput {
    const simulate = parseSimulate(
      formField(req.body, 'simulate'),
      UPLOAD_SIMULATIONS,
      this.config,
    );
    // Browsers send every line break of a textarea as \r\n, the limit counts what is stored.
    const description = formField(req.body, 'description')?.replace(/\r\n/g, '\n') ?? null;
    if (description !== null && description.length > MAX_DESCRIPTION_LENGTH)
      throw badRequest(`Popis změny smí mít nejvýš ${MAX_DESCRIPTION_LENGTH} znaků.`);
    if (!req.file && !req.archiveTooLarge) throw badRequest('Chybí soubor s archivem ZIP.');
    return {
      user,
      simulate,
      description,
      archivePath: req.file?.path ?? null,
      signal: clientGone(req),
    };
  }
}
