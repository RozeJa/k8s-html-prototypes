import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { pipeline } from 'node:stream';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { FaultService } from '../faults/fault.service';
import { PrismaClient } from '../generated/prisma/client';
import { isSafePath, StorageService, type StoredFile } from '../storage/storage.service';

/** The object path of a request path: decoded, `/` means `index.html`, `null` when unsafe. */
function filePath(requestPath: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(requestPath).slice(1);
  } catch {
    return null;
  }
  if (path === '' || path.endsWith('/')) path += 'index.html';
  return isSafePath(path) ? path : null;
}

/** Serves the current version of an active prototype on `<sub>.<domain>`, anonymously (FR-09). */
@Injectable()
export class PrototypeSite {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaClient,
    private readonly storage: StorageService,
    private readonly faults: FaultService,
  ) {}

  async handle(req: Request, res: Response, subdomain: string): Promise<void> {
    if (this.faults.isActive({ kind: 'serving', subdomain })) {
      res.sendStatus(500);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.set('Allow', 'GET, HEAD').sendStatus(405);
      return;
    }
    const file = await this.find(subdomain, req.path);
    if (!file) {
      res.sendStatus(404);
      return;
    }
    this.send(req, res, file);
  }

  /** Pipes `file.body` into `res` or destroys it: an abandoned body holds its S3 socket forever. */
  private send(req: Request, res: Response, file: StoredFile): void {
    let piped = false;
    try {
      // The visitor may have left during the lookup, piping into a closed response throws.
      if (res.destroyed) return;
      // writeHead, not res.set: Express would append a charset to the stored Content-Type.
      res.writeHead(200, {
        'Content-Type': file.contentType,
        'Content-Length': file.contentLength,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      // A visitor who stops reading would hold the response and its S3 read forever.
      res.setTimeout(this.config.servingIdleTimeoutMs, () => res.destroy());
      // pipeline destroys both streams when either fails. The status is sent, a failure can only
      // cut the response short, and a visitor leaving early is routine, so nothing is reported.
      pipeline(file.body, res, () => undefined);
      piped = true;
    } finally {
      if (!piped) file.body.destroy();
    }
  }

  private async find(subdomain: string, requestPath: string): Promise<StoredFile | null> {
    const path = filePath(requestPath);
    if (!path) return null;
    const prototype = await this.prisma.prototype.findFirst({
      where: { subdomain, state: 'AKTIVNI' },
      select: { id: true, currentVersion: { select: { number: true } } },
    });
    if (!prototype?.currentVersion) return null;
    const { id: prototypeId, currentVersion } = prototype;
    return this.storage.read({ prototypeId, versionNumber: currentVersion.number }, path);
  }
}
