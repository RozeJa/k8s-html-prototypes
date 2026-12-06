import { stat } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { countNumber, plural } from '../common/czech';
import { hasForbiddenKeyChar } from '../storage/key-chars';
import { sortErrors, type CheckError, type CheckResult, type CheckRule } from './check-error';
import { MAX_KEY_BYTES, ZipArchive, ZipLibraryError, type ArchiveEntry } from './zip-archive';

const FORBIDDEN_FOLDER = /^(\.git|node_modules)$/i;
// SVC-01 matches these against folder names too, a `.env/` folder leaks secrets as well (Q-B03-1).
const FORBIDDEN_NAME = /^(\.env|id_rsa)|\.(pem|key|p12|pfx)$/i;
// Extra fields (Unicode path repeats the name) and the comment of one entry, on average.
const ENTRY_EXTRA_BYTES = 2048;
// A header, a name of MAX_KEY_BYTES and the extras. Bounds the time and memory for names before
// the directory is read.
const DIRECTORY_BYTES_PER_ENTRY = 46 + MAX_KEY_BYTES + ENTRY_EXTRA_BYTES;
// The ZIP64 end record and its locator lie between the directory and the end record.
const ZIP64_END_BYTES = 56 + 20;

/**
 * FR-07 wants every error at once, but an archive of 20 000 bad names gives 70 000 of them and
 * holding them all costs over 1 GB (NFR-04), so a response carries at most this many.
 */
export const MAX_CHECK_ERRORS = 100;

/** Rules K1-K6 of SVC-01 over a ZIP file on disk, without extracting it. */
@Injectable()
export class ArchiveChecker {
  private readonly allowedExtensions: Set<string>;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.allowedExtensions = new Set(config.allowedExtensions);
  }

  /** Every violated rule at once, `[]` when the archive passes. See `evaluate`. */
  async check(path: string, maxErrors = MAX_CHECK_ERRORS): Promise<CheckError[]> {
    return (await this.evaluate(path, maxErrors)).errors;
  }

  /**
   * The errors and their real count. Over `maxErrors + 1` errors only the first `maxErrors` are
   * kept and a summary of the others ends the list, so a summary always stands for at least two.
   */
  async evaluate(path: string, maxErrors = MAX_CHECK_ERRORS): Promise<CheckResult> {
    // Outside the K1 try: a missing temp file is a server error, not an invalid upload.
    const { size } = await stat(path);
    let archive: ZipArchive;
    try {
      archive = await ZipArchive.open(path);
    } catch (error) {
      if (error instanceof ZipLibraryError) throw error;
      return single(k1());
    }
    try {
      const { maxArchiveEntries } = this.config;
      if (archive.entryCount > maxArchiveEntries)
        return single(
          k2(`Archiv obsahuje víc než ${countNumber.format(maxArchiveEntries)} položek.`),
        );
      if (archive.directorySize > archive.entryCount * DIRECTORY_BYTES_PER_ENTRY + ZIP64_END_BYTES)
        return single(
          k2(
            `Seznam souborů v archivu je příliš velký: jména souborů smí mít nejvýš ${MAX_KEY_BYTES} bajtů a komentáře a doplňující pole položek nejvýš ${ENTRY_EXTRA_BYTES} bajtů.`,
          ),
        );
      let entries: ArchiveEntry[];
      try {
        entries = await archive.readEntries();
      } catch {
        return single(k1());
      }
      return this.checkEntries(size, entries, new ErrorCollector(maxErrors));
    } finally {
      archive.close();
    }
  }

  /** K2 for an upload that went over MAX_ARCHIVE_BYTES and was not stored at all. */
  tooLarge(): CheckError {
    return k2(
      `Archiv nebo jeho rozbalený obsah je větší než ${formatSize(this.config.maxArchiveBytes)}.`,
    );
  }

  private checkEntries(
    archiveSize: number,
    entries: ArchiveEntry[],
    errors: ErrorCollector,
  ): CheckResult {
    // The portal could not extract such an archive, so it is not a usable ZIP.
    if (entries.some((e) => !e.decodable)) return single(k1());

    const limit = this.config.maxArchiveBytes;
    const contentSize = entries.reduce((sum, e) => sum + e.size, 0);
    if (archiveSize > limit || contentSize > limit) errors.push(this.tooLarge());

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

    return errors.result();
  }
}

/** Keeps the first `max + 1` errors in report order and only counts the others per rule. */
class ErrorCollector {
  private kept: CheckError[] = [];
  private readonly counts = new Map<CheckRule, number>();
  private total = 0;

  constructor(private readonly max: number) {}

  push(error: CheckError): void {
    this.total += 1;
    this.counts.set(error.rule, (this.counts.get(error.rule) ?? 0) + 1);
    this.kept.push(error);
    // Trimming in batches keeps the sorting cheap while tens of thousands of errors pass.
    if (this.kept.length >= 2 * this.max + 100) this.kept = this.first(this.max + 1);
  }

  /** All errors up to `max + 1`, otherwise the first `max` and a summary of the others. */
  result(): CheckResult {
    const { total } = this;
    if (total <= this.max + 1) return { errors: this.first(total), total };
    const shown = this.first(this.max);
    const omitted = new Map(this.counts);
    for (const e of shown) omitted.set(e.rule, omitted.get(e.rule)! - 1);
    const count = total - shown.length;
    let rule: CheckRule = 'K1';
    let most = 0;
    // Rules in K1-K6 order, so a tie goes to the earlier one.
    for (const [r, n] of [...omitted].sort(([a], [b]) => (a < b ? -1 : 1)))
      if (n > most) [rule, most] = [r, n];
    const others = `${plural(count, 'další', 'další', 'dalších')} ${countNumber.format(count)} ${plural(count, 'chyba', 'chyby', 'chyb')}`;
    return { errors: [...shown, { rule, file: null, message: `… a ${others}.` }], total };
  }

  private first(n: number): CheckError[] {
    return sortErrors(this.kept).slice(0, n);
  }
}

function single(error: CheckError): CheckResult {
  return { errors: [error], total: 1 };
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
