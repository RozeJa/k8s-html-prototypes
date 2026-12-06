import { crc32 } from 'node:zlib';

export interface RawZipEntry {
  /** Written byte for byte, a string as UTF-8. */
  name: string | Buffer;
  data?: string | Buffer;
  /** Extra field block of the central and the local header, see `extraField`. */
  extra?: Buffer;
  /** Entry comment, only in the central directory. */
  comment?: string | Buffer;
  /** General purpose bit 11. Default true, fflate sets it only for non-ASCII names. */
  utf8?: boolean;
}

const UNIX_FILE = (0o100644 << 16) >>> 0;
const bytes = (value: string | Buffer | undefined) =>
  value === undefined ? Buffer.alloc(0) : Buffer.isBuffer(value) ? value : Buffer.from(value);

/** One extra field: id, length, data. */
export function extraField(id: number, data: Buffer): Buffer {
  const header = Buffer.alloc(4);
  header.writeUInt16LE(id, 0);
  header.writeUInt16LE(data.length, 2);
  return Buffer.concat([header, data]);
}

/**
 * Info-ZIP Unicode Path extra field (0x7075). `crcOf` is the name its CRC is computed from, readers
 * use the field only when it matches the raw name of the entry.
 */
export function unicodePathField(unicodeName: string, crcOf: Buffer, version = 1): Buffer {
  const data = Buffer.alloc(5);
  data.writeUInt8(version, 0);
  data.writeUInt32LE(crc32(crcOf), 1);
  return extraField(0x7075, Buffer.concat([data, Buffer.from(unicodeName)]));
}

/**
 * A ZIP of stored entries with fields no zip library lets tests set: repeated extra fields, entry
 * comments, exact directory sizes. No ZIP64, at most 65 535 entries.
 */
export function buildRawZip(entries: RawZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = bytes(e.name);
    const data = bytes(e.data);
    const extra = bytes(e.extra);
    const comment = bytes(e.comment);
    const flags = e.utf8 === false ? 0 : 0x800;
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(extra.length, 28);
    locals.push(local, name, extra, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt16LE(comment.length, 32);
    central.writeUInt32LE(UNIX_FILE, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name, extra, comment);

    offset += 30 + name.length + extra.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** Size of the central directory entry `buildRawZip` writes for `e`. */
export function centralEntrySize(e: RawZipEntry): number {
  return 46 + bytes(e.name).length + bytes(e.extra).length + bytes(e.comment).length;
}
