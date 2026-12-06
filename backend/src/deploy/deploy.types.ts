import { HttpException, HttpStatus } from '@nestjs/common';
import type { Action, Simulate } from '../api/api.types';
import type { SessionUser } from '../auth/request';
import type { CheckError } from '../checks/check-error';

/** Checked by the controller. */
export interface DeployInput {
  user: SessionUser;
  simulate: Simulate | null;
  /** Aborted when the client goes away, a change still waiting for its lock then does not run. */
  signal: AbortSignal;
}

export interface UploadInput extends DeployInput {
  /**
   * The temp file, removed by the upload interceptor when the request ends. `null` when the upload
   * went over MAX_ARCHIVE_BYTES and was not stored.
   */
  archivePath: string | null;
  /** `\r\n` already turned into `\n`, at most 500 characters. */
  description: string | null;
}

/** What a change is about, the fields `DeployResult` and the history entry share. */
export interface DeployTarget {
  action: Action;
  prototypeId: string;
  subdomain: string;
  versionNumber: number | null;
  /** What the subdomain serves once the change is over, `null` = nothing. */
  currentVersionNumber: number | null;
}

/** SVC-01 failed: `422 { errors, total }`, nothing was changed (FR-07, FR-16). */
export class CheckFailedException extends HttpException {
  /** `total` counts also the errors a summary error stands for. */
  constructor(errors: CheckError[], total = errors.length) {
    super({ errors, total }, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}
