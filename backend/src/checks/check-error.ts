import { ServiceUnavailableException } from '@nestjs/common';

/** Rule ids of SVC-01, the shape is `CheckError` in docs/api.md. */
export type CheckRule = 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'S1' | 'S2' | 'S3';

export interface CheckError {
  rule: CheckRule;
  file: string | null;
  message: string;
}

/** `total` counts every violation, also those a summary error stands for. */
export interface CheckResult {
  errors: CheckError[];
  total: number;
}

/** The database could not be read during the check (SVC-01, docs/api.md 503). */
export const checkUnavailable = () =>
  new ServiceUnavailableException({ message: 'Kontrolu nelze dokončit, zkuste to znovu.' });

/** By rule, then by file in code unit order, so the result does not depend on the archive order. */
export function sortErrors(errors: CheckError[]): CheckError[] {
  const key = (e: CheckError) => `${e.rule}\0${e.file ?? ''}`;
  return errors.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}
