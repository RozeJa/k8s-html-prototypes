import { zipSync, type Zippable } from 'fflate';

/** File content, an explicit directory entry, or a symbolic link pointing to `symlink`. */
export type ZipContent = string | Uint8Array | { dir: true } | { symlink: string };

const S_IFLNK = 0o120777;
const UNIX = 3;

/**
 * Builds a .zip in memory. Paths are written verbatim, so tests can also create
 * entries an ordinary zip tool refuses (`../x`, `/abs`, symlinks).
 */
export function buildZip(files: Record<string, ZipContent>): Buffer {
  const entries: Zippable = {};
  for (const [path, content] of Object.entries(files)) {
    if (typeof content === 'string') entries[path] = new TextEncoder().encode(content);
    else if (content instanceof Uint8Array) entries[path] = content;
    else if ('dir' in content) entries[path.replace(/\/?$/, '/')] = new Uint8Array(0);
    else
      entries[path] = [
        new TextEncoder().encode(content.symlink),
        // Unix mode lives in the upper 16 bits of the external attributes.
        { os: UNIX, attrs: S_IFLNK * 0x10000 },
      ];
  }
  return Buffer.from(zipSync(entries));
}
