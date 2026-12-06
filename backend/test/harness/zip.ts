import { zipSync, type Zippable } from 'fflate';

/**
 * File content, an explicit directory entry, a symbolic link pointing to `symlink`, or a file
 * with a Unix mode as zip on Linux writes it or stored without compression (`level: 0`).
 * `os` is the host from "version made by", default Unix.
 */
export type ZipContent =
  | string
  | Uint8Array
  | { dir: true; mode?: number }
  | { symlink: string; os?: number }
  | { data: string; mode?: number; level?: 0 };

const S_IFLNK = 0o120777;
const UNIX = 3;

/** Unix mode lives in the upper 16 bits of the external attributes. */
const unix = (mode: number, os = UNIX) => ({ os, attrs: mode * 0x10000 });
const encode = (text: string) => new TextEncoder().encode(text);

/**
 * Builds a .zip in memory. Paths are written verbatim, so tests can also create
 * entries an ordinary zip tool refuses (`../x`, `/abs`, symlinks).
 */
export function buildZip(files: Record<string, ZipContent>): Buffer {
  const entries: Zippable = {};
  for (const [path, content] of Object.entries(files)) {
    if (typeof content === 'string') entries[path] = encode(content);
    else if (content instanceof Uint8Array) entries[path] = content;
    else if ('dir' in content) {
      const dir = path.replace(/\/?$/, '/');
      entries[dir] =
        content.mode === undefined ? new Uint8Array(0) : [new Uint8Array(0), unix(content.mode)];
    } else if ('symlink' in content)
      entries[path] = [encode(content.symlink), unix(S_IFLNK, content.os)];
    else
      entries[path] = [
        encode(content.data),
        { ...(content.mode === undefined ? {} : unix(content.mode)), level: content.level },
      ];
  }
  return Buffer.from(zipSync(entries));
}
