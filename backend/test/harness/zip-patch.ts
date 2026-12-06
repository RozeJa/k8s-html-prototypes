const EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const CENTRAL_HEADER_SIGNATURE = 0x02014b50;

export interface EntryPatch {
  /** Declared uncompressed size, the data stays as is. */
  size?: number;
  /** General purpose bit flag, bit 0 = encrypted. */
  flags?: number;
  compressionMethod?: number;
  compressedSize?: number;
  /** Where the central directory says the local header is. */
  localHeaderOffset?: number;
  /** New name of the same byte length, gives two entries with one name or raw bytes no encoder writes. */
  rename?: string | Buffer;
}

/**
 * Rewrites header fields of entry `name` in the central directory and in its local header, so
 * tests get archives no zip tool writes (gigabytes declared, encryption, unknown compression).
 * Only for archives from `buildZip` (no ZIP64, no archive comment).
 */
export function patchEntry(zip: Buffer, name: string, patch: EntryPatch): Buffer {
  const out = Buffer.from(zip);
  const eocd = out.lastIndexOf(EOCD_SIGNATURE);
  const entries = out.readUInt16LE(eocd + 10);
  let offset = out.readUInt32LE(eocd + 16);
  for (let i = 0; i < entries; i++) {
    if (out.readUInt32LE(offset) !== CENTRAL_HEADER_SIGNATURE) break;
    const nameLength = out.readUInt16LE(offset + 28);
    const entryName = out.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (entryName === name) {
      const local = out.readUInt32LE(offset + 42);
      if (patch.flags !== undefined) {
        out.writeUInt16LE(patch.flags, offset + 8);
        out.writeUInt16LE(patch.flags, local + 6);
      }
      if (patch.compressionMethod !== undefined) {
        out.writeUInt16LE(patch.compressionMethod, offset + 10);
        out.writeUInt16LE(patch.compressionMethod, local + 8);
      }
      if (patch.compressedSize !== undefined) {
        out.writeUInt32LE(patch.compressedSize, offset + 20);
        out.writeUInt32LE(patch.compressedSize, local + 18);
      }
      if (patch.size !== undefined) {
        out.writeUInt32LE(patch.size, offset + 24);
        out.writeUInt32LE(patch.size, local + 22);
      }
      if (patch.rename !== undefined) {
        const renamed = Buffer.from(patch.rename);
        if (renamed.length !== nameLength) throw new Error('rename must keep the name length');
        renamed.copy(out, offset + 46);
        renamed.copy(out, local + 30);
      }
      if (patch.localHeaderOffset !== undefined)
        out.writeUInt32LE(patch.localHeaderOffset, offset + 42);
      return out;
    }
    offset += 46 + nameLength + out.readUInt16LE(offset + 30) + out.readUInt16LE(offset + 32);
  }
  throw new Error(`Entry ${name} not found in the archive`);
}

/** A tiny archive claiming gigabytes of content (AK-09 b) without compressing gigabytes. */
export function withDeclaredSize(zip: Buffer, name: string, size: number): Buffer {
  return patchEntry(zip, name, { size });
}

/** Rewrites the entry count in the end of central directory record, the directory stays as is. */
export function withEntryCount(zip: Buffer, count: number): Buffer {
  const out = Buffer.from(zip);
  const eocd = out.lastIndexOf(EOCD_SIGNATURE);
  out.writeUInt16LE(count, eocd + 8);
  out.writeUInt16LE(count, eocd + 10);
  return out;
}

/** Appends an archive comment, it lies after the end of central directory record. */
export function withComment(zip: Buffer, comment: string): Buffer {
  const out = Buffer.concat([zip, Buffer.from(comment)]);
  out.writeUInt16LE(Buffer.byteLength(comment), out.lastIndexOf(EOCD_SIGNATURE) + 20);
  return out;
}
