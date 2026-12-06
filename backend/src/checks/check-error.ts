/** Rule ids of SVC-01, the shape is `CheckError` in docs/api.md. */
export type CheckRule = 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'S1' | 'S2' | 'S3';

export interface CheckError {
  rule: CheckRule;
  file: string | null;
  message: string;
}

/** By rule, then by file in code unit order, so the result does not depend on the archive order. */
export function sortErrors(errors: CheckError[]): CheckError[] {
  const key = (e: CheckError) => `${e.rule}\0${e.file ?? ''}`;
  return errors.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}
