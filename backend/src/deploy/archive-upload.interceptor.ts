import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { RequestHandler, Response } from 'express';
import multer, { MulterError } from 'multer';
import { rm } from 'node:fs/promises';
import { finalize, type Observable } from 'rxjs';
import type { PortalRequest } from '../auth/request';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';

export type UploadRequest = PortalRequest & {
  file?: Express.Multer.File;
  /** Set when the archive went over the limit and multer dropped it. */
  archiveTooLarge?: boolean;
};

/**
 * Stores the `archive` field in TMP_DIR, never in memory, and removes it when the request ends,
 * whatever the outcome. One byte over MAX_ARCHIVE_BYTES is still stored so the check reports K2
 * with the other rules; anything larger is cut off and only marked.
 */
@Injectable()
export class ArchiveUploadInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ArchiveUploadInterceptor.name);
  private readonly upload: RequestHandler;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.upload = multer({
      storage: multer.diskStorage({ destination: config.tmpDir }),
      limits: { fileSize: config.maxArchiveBytes + 1, files: 1 },
    }).single('archive');
  }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const req = http.getRequest<UploadRequest>();
    const err = await new Promise<Error | undefined>((resolve) =>
      this.upload(req, http.getResponse<Response>(), (e?: unknown) => resolve(e as Error)),
    );
    // Multer removed the partial file. The text fields before the archive are in `req.body`.
    if (err instanceof MulterError && err.code === 'LIMIT_FILE_SIZE') req.archiveTooLarge = true;
    // Busboy reports a malformed body without a code, a disk failure has one and stays a 500.
    else if (err instanceof MulterError || (err && !(err as NodeJS.ErrnoException).code))
      throw new BadRequestException({ message: 'Formulář s archivem se nepodařilo přečíst.' });
    else if (err) throw err;
    return next.handle().pipe(finalize(() => void this.remove(req.file?.path)));
  }

  private async remove(path: string | undefined): Promise<void> {
    if (!path) return;
    try {
      await rm(path, { force: true });
    } catch (e) {
      this.logger.error(`Temp file ${path} could not be removed: ${String(e)}`);
    }
  }
}
