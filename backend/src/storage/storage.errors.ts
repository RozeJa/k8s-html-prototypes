/** A key would fall outside `<id>/v<n>/` or `<id>/` (NFR-03). Nothing was touched. */
export class InvalidStorageKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidStorageKeyError';
  }
}

/**
 * Any failure of `writeFiles`, `cause` says why. `writtenKeys` are the keys written or attempted,
 * the failed one included, SVC-06 deletes exactly these.
 */
export class StorageWriteError extends Error {
  constructor(
    readonly writtenKeys: string[],
    options: { cause: unknown },
  ) {
    super('Zápis do úložiště selhal', options);
    this.name = 'StorageWriteError';
  }
}

/** Any failure of `deleteKeys` or `deletePrefix`, `cause` says why. */
export class StorageDeleteError extends Error {
  constructor(options: { cause: unknown }) {
    super('Mazání v úložišti selhalo', options);
    this.name = 'StorageDeleteError';
  }
}
