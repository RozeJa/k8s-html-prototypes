import type { Readable } from 'node:stream';
import { getFileNameLowLevel, openPromise, type Entry, type ZipFile } from 'yauzl';

// Hosts in "version made by" whose external attributes carry a Unix mode: Unix and OS X.
const UNIX_HOSTS = new Set([3, 19]);
const S_IFMT = 0o170000;
const S_IFLNK = 0o120000;
const DEFLATE = 8;
const END_RECORD_BYTES = 22;
const SHOWN_CHARS = 200;
const UNICODE_PATH_FIELD = 0x7075;

/**
 * Longest storage key in UTF-8 bytes. Garage on LMDB refuses keys over 511 B, the `<id>/v<n>/`
 * prefix and a margin leave 400.
 */
export const MAX_KEY_BYTES = 400;

/** The installed yauzl does not behave as this code relies on, a server fault and not a bad archive. */
export class ZipLibraryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipLibraryError';
  }
}

export interface ArchiveEntry {
  /**
   * Name from the archive with `\` turned into `/`, as check errors report it. A name over
   * MAX_KEY_BYTES is shortened to its start and `…`.
   */
  path: string;
  /** Segments of the name without empty and `.` ones. */
  segments: string[];
  /** `segments` joined by `/`, the storage key below the version prefix. */
  key: string;
  /**
   * The key is over MAX_KEY_BYTES. `segments` and `key` are then empty, so thousands of such
   * names neither fill the memory nor slow down sets keyed by them.
   */
  keyTooLong: boolean;
  isDirectory: boolean;
  isSymlink: boolean;
  /** Declared uncompressed size, the real one is known only while streaming. */
  size: number;
  /** False for encrypted entries and compression methods yauzl cannot decode. */
  decodable: boolean;
  /** Where the file data starts, from the local header. */
  dataStart: number;
  compressedSize: number;
  deflated: boolean;
}

/**
 * A ZIP on disk. `open` reads only the end of central directory record, so the caller can refuse
 * a huge `entryCount` or `directorySize` before the directory is read.
 */
export class ZipArchive {
  private constructor(
    private readonly zip: ZipFile,
    private readonly directoryOffset: number,
  ) {}

  /** Rejects when the file is not a ZIP. The caller closes the archive. */
  static async open(path: string): Promise<ZipArchive> {
    // decodeStrings: false, because yauzl would otherwise fail the whole archive on the first `..`.
    const zip = await openPromise(path, {
      lazyEntries: true,
      decodeStrings: false,
      autoClose: false,
    });
    // yauzl keeps the directory offset only as its read cursor, an internal field another yauzl
    // version may lack. Without it the directory budget would compare against NaN and pass.
    const { readEntryCursor } = zip as unknown as { readEntryCursor: unknown };
    if (typeof readEntryCursor !== 'number') {
      zip.close();
      throw new ZipLibraryError(
        'yauzl has no numeric readEntryCursor, the version is not supported',
      );
    }
    return new ZipArchive(zip, readEntryCursor);
  }

  /** Declared in the end of central directory record, nothing else is read yet. */
  get entryCount(): number {
    return this.zip.entryCount;
  }

  /**
   * Bytes between the declared directory start and the end record, known before the directory is
   * read. With ZIP64 it includes the ZIP64 end record and locator.
   */
  get directorySize(): number {
    return this.zip.fileSize - END_RECORD_BYTES - this.zip.comment.length - this.directoryOffset;
  }

  /**
   * The central directory and the local header of every entry, rejects when any of them is not
   * readable or points outside the file. Call at most once. CRC-32 is not verified.
   */
  async readEntries(): Promise<ArchiveEntry[]> {
    const entries: ArchiveEntry[] = [];
    for await (const raw of this.zip.eachEntry()) {
      const { fileDataStart } = await this.zip.readLocalFileHeaderPromise(raw, { minimal: true });
      entries.push(toArchiveEntry(raw, fileDataStart));
    }
    return entries;
  }

  /** Decompressed data of a decodable entry, a deflated one errors when it does not match the declared size. */
  openReadStream(entry: ArchiveEntry): Promise<Readable> {
    if (!entry.decodable) return Promise.reject(new Error(`Entry ${entry.path} is not decodable`));
    // Stored entries need no size check: yauzl refused the directory if their sizes differ.
    // Not openReadStreamLowLevelPromise, in yauzl 3.4.0 it calls openReadStream by mistake.
    return new Promise((resolve, reject) =>
      this.zip.openReadStreamLowLevel(
        entry.dataStart,
        entry.compressedSize,
        0,
        entry.compressedSize,
        entry.deflated,
        entry.size,
        (error, stream) => (error ? reject(error) : resolve(stream)),
      ),
    );
  }

  close(): void {
    this.zip.close();
  }
}

function toArchiveEntry(raw: Entry, dataStart: number): ArchiveEntry {
  // strictFileNames false converts `\` to `/`, ZIPs from old Windows tools use it as the separator.
  // Only the first Unicode Path field counts: yauzl would try every one until a CRC matches.
  const unicodePath = raw.extraFields.find((f) => f.id === UNICODE_PATH_FIELD);
  const path = getFileNameLowLevel(
    raw.generalPurposeBitFlag,
    raw.fileNameRaw,
    unicodePath ? [unicodePath] : [],
    false,
  );
  const segments = path.split('/').filter((s) => s !== '' && s !== '.');
  const key = segments.join('/');
  const keyTooLong = Buffer.byteLength(key) > MAX_KEY_BYTES;
  const mode = raw.externalFileAttributes >>> 16;
  return {
    path: shorten(path),
    segments: keyTooLong ? [] : segments,
    key: keyTooLong ? '' : key,
    keyTooLong,
    isDirectory: path.endsWith('/'),
    isSymlink: UNIX_HOSTS.has(raw.versionMadeBy >> 8) && (mode & S_IFMT) === S_IFLNK,
    size: raw.uncompressedSize,
    decodable: raw.canDecodeFileData(),
    dataStart,
    compressedSize: raw.compressedSize,
    deflated: raw.compressionMethod === DEFLATE,
  };
}

function shorten(path: string): string {
  if (Buffer.byteLength(path) <= MAX_KEY_BYTES) return path;
  const code = path.charCodeAt(SHOWN_CHARS - 1);
  const end = code >= 0xd800 && code <= 0xdbff ? SHOWN_CHARS - 1 : SHOWN_CHARS;
  // A plain slice would keep the whole name alive.
  return Buffer.from(`${path.slice(0, end)}…`).toString();
}
