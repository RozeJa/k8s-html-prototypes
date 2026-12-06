import { stat } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { hasForbiddenKeyChar } from '../storage/key-chars';
import { sortErrors, type CheckError } from './check-error';
import { MAX_KEY_BYTES, ZipArchive, type ArchiveEntry } from './zip-archive';

const FORBIDDEN_FOLDER = /^(\.git|node_modules)$/i;
// SVC-01 matches these against folder names too, a `.env/` folder leaks secrets as well (Q-B03-1).
const FORBIDDEN_NAME = /^(\.env|id_rsa)|\.(pem|key|p12|pfx)$/i;
// A header, a name of MAX_KEY_BYTES, room for extra fields (Unicode path repeats the name) and
// a comment. Bounds the time and memory for names before the directory is read.
const DIRECTORY_BYTES_PER_ENTRY = 46 + MAX_KEY_BYTES + 2048;
// The ZIP64 end record and its locator lie between the directory and the end record.
const ZIP64_END_BYTES = 56 + 20;

/** Rules K1-K6 of SVC-01 over a ZIP file on disk, without extracting it. */
@Injectable()
export class ArchiveChecker {
  private readonly allowedExtensions: Set<string>;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.allowedExtensions = new Set(config.allowedExtensions);
  }

  /** Every violated rule at once, `[]` when the archive passes. */
  async check(path: string): Promise<CheckError[]> {
    // Outside the K1 try: a missing temp file is a server error, not an invalid upload.
    const { size } = await stat(path);
    let archive: ZipArchive;
    try {
      archive = await ZipArchive.open(path);
    } catch {
      return [k1()];
    }
    try {
      const { maxArchiveEntries } = this.config;
      if (archive.entryCount > maxArchiveEntries)
        return [k2(`Archiv obsahuje víc než ${countNumber.format(maxArchiveEntries)} položek.`)];
      if (archive.directorySize > archive.entryCount * DIRECTORY_BYTES_PER_ENTRY + ZIP64_END_BYTES)
        return [
          k2(
            `Seznam souborů v archivu je příliš velký. Jména souborů smí mít nejvýš ${MAX_KEY_BYTES} bajtů.`,
          ),
        ];
      let entries: ArchiveEntry[];
      try {
        entries = await archive.readEntries();
      } catch {
        return [k1()];
      }
      return this.checkEntries(size, entries);
    } finally {
      archive.close();
    }
  }

  private checkEntries(archiveSize: number, entries: ArchiveEntry[]): CheckError[] {
    // The portal could not extract such an archive in B07, so it is not a usable ZIP.
    if (entries.some((e) => !e.decodable)) return [k1()];

    const errors: CheckError[] = [];
    const limit = this.config.maxArchiveBytes;
    const contentSize = entries.reduce((sum, e) => sum + e.size, 0);
    if (archiveSize > limit || contentSize > limit)
      errors.push(k2(`Archiv nebo jeho rozbalený obsah je větší než ${formatSize(limit)}.`));

    if (!entries.some((e) => !e.isDirectory && e.key === 'index.html'))
      errors.push({
        rule: 'K3',
        file: null,
        message: 'V kořeni archivu chybí index.html. Zabalte obsah složky, ne složku samotnou.',
      });

    const forbiddenFolders = new Set<string>();
    const files = new Set<string>();
    const duplicates = new Set<string>();
    for (const entry of entries) {
      const error = k6(entry);
      if (error) errors.push(error);
      if (entry.keyTooLong) continue;
      if (!entry.isDirectory) {
        if (files.has(entry.key)) duplicates.add(entry.key);
        files.add(entry.key);
      }

      const folder = forbiddenFolder(entry);
      if (folder) {
        // One error per folder, its content is not checked by K4 and K5 any more.
        forbiddenFolders.add(folder);
        continue;
      }
      if (entry.isDirectory) continue;
      const name = entry.segments.at(-1) ?? '';
      if (!this.allowedExtensions.has(extension(name)))
        errors.push({
          rule: 'K4',
          file: entry.path,
          message: `Soubor ${entry.path} má nepovolenou příponu. Nahrajte sestavený prototyp.`,
        });
      if (FORBIDDEN_NAME.test(name))
        errors.push({
          rule: 'K5',
          file: entry.path,
          message: `Archiv obsahuje zakázaný soubor ${entry.path}.`,
        });
    }
    for (const key of duplicates)
      errors.push({ rule: 'K6', file: key, message: `Archiv obsahuje soubor ${key} vícekrát.` });
    for (const folder of forbiddenFolders)
      errors.push({
        rule: 'K5',
        file: folder,
        message: `Archiv obsahuje zakázanou složku ${folder}.`,
      });

    return sortErrors(errors);
  }
}

function k1(): CheckError {
  return { rule: 'K1', file: null, message: 'Soubor není platný archiv ZIP.' };
}

function k2(message: string): CheckError {
  return { rule: 'K2', file: null, message };
}

/**
 * At most one error per entry. Control characters, characters outside XML 1.0 and long keys break
 * S3 writes and deletes. The key holds every character of the name that is not a separator.
 */
function k6({ path, segments, key, keyTooLong, isSymlink }: ArchiveEntry): CheckError | null {
  const error = (message: string): CheckError => ({ rule: 'K6', file: path, message });
  if (keyTooLong) return error(`Cesta ${path} je delší než ${MAX_KEY_BYTES} bajtů.`);
  if (path.startsWith('/') || segments.includes('..')) return error(`Neplatná cesta ${path}.`);
  if ([...key].some((c) => c <= '\u001f' || c === '\u007f'))
    return error(`Cesta ${path} obsahuje řídicí znak.`);
  // Outside XML 1.0, Garage could not delete the prototype any more.
  if (hasForbiddenKeyChar(key)) return error(`Cesta ${path} obsahuje nepovolený znak.`);
  if (isSymlink) return error(`Soubor ${path} je symbolický odkaz.`);
  return null;
}

/** The outermost forbidden folder the entry is in or is, with a trailing `/`. */
function forbiddenFolder(entry: ArchiveEntry): string | null {
  const folders = entry.isDirectory ? entry.segments : entry.segments.slice(0, -1);
  const index = folders.findIndex((s) => FORBIDDEN_FOLDER.test(s) || FORBIDDEN_NAME.test(s));
  return index < 0 ? null : `${folders.slice(0, index + 1).join('/')}/`;
}

/** Lower-cased part after the last dot, `''` when there is none. */
function extension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

const countNumber = new Intl.NumberFormat('cs-CZ');

// Same units and rounding as formatSize in the frontend, the default limit gives "1 GB".
const sizeNumber = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1, useGrouping: false });
const SIZE_UNITS = ['B', 'kB', 'MB', 'GB'];

function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (Math.round(value * 10) / 10 >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${sizeNumber.format(value)} ${SIZE_UNITS[unit]}`;
}
