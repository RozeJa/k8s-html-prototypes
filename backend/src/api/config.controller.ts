import { Controller, Get, Inject } from '@nestjs/common';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import type { ConfigResponse } from './api.types';

/** Matches the `VarChar(500)` of `Version.description`. */
export const MAX_DESCRIPTION_LENGTH = 500;

@Controller('api/config')
export class ConfigController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  get(): ConfigResponse {
    return {
      domain: this.config.prototypeDomain,
      portalHost: this.config.portalHost,
      maxDescriptionLength: MAX_DESCRIPTION_LENGTH,
      maxArchiveBytes: this.config.maxArchiveBytes,
      demoFaults: this.config.demoFaults,
    };
  }
}
