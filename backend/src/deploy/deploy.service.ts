import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { pipeline, Transform } from 'node:stream';
import { prototypeNotFound, UUID } from '../api/api.mappers';
import type { DeployResult } from '../api/api.types';
import { ArchiveChecker, MAX_CHECK_ERRORS } from '../checks/archive-checker';
import { checkUnavailable, type CheckError } from '../checks/check-error';
import { SubdomainChecker, subdomainTaken } from '../checks/subdomain-checker';
import { ZipArchive, type ArchiveEntry } from '../checks/zip-archive';
import { countNumber, plural } from '../common/czech';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { FaultService } from '../faults/fault.service';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { describeError, oneLine } from '../notifications/notification';
import { StorageWriteError } from '../storage/storage.errors';
import {
  StorageService,
  versionPrefix,
  type FileToWrite,
  type VersionRef,
} from '../storage/storage.service';
import { AvailabilityCheck } from './availability-check';
import { DeployOutcome, RestoreError } from './deploy-outcome';
import {
  CheckFailedException,
  type DeployInput,
  type DeployTarget,
  type UploadInput,
} from './deploy.types';
import { changeUnavailable, PrototypeLock } from './prototype-lock';
import { STEP, StepLog } from './step-log';

const SAVE_FAILED = 'Archiv se nepodařilo uložit jako novou verzi.';
const STORAGE_WRITE_FAILED = 'Zápis souborů do úložiště selhal.';
const VERSION_RECORD_FAILED = 'Záznam verze se nepodařilo zapsat do databáze.';
/** Largest `Version.number` the database column holds. */
const MAX_VERSION_NUMBER = 2 ** 31 - 1;

/** Extraction state shared with the streams; `fault` is set when the archive data failed. */
interface Tally {
  bytes: number;
  indexSha256: string | null;
  fault: ArchiveDataError | null;
}

type UploadTarget = DeployTarget & {
  action: 'NOVY_PROTOTYP' | 'NOVA_VERZE';
  versionNumber: number;
};

/** The archive data, not the storage, failed while it was written. `message` is for the user. */
class ArchiveDataError extends Error {}

/** What SVC-02 got done before it stopped, SVC-06 undoes exactly this. */
interface Saved {
  keys: string[];
  versionId: string | null;
  previousVersionId: string | null;
}

/** The BPMN flow of the portal lane, UC-01 to UC-04. */
@Injectable()
export class DeployService {
  private readonly logger = new Logger(DeployService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaClient,
    private readonly archives: ArchiveChecker,
    private readonly subdomains: SubdomainChecker,
    private readonly storage: StorageService,
    private readonly faults: FaultService,
    private readonly availability: AvailabilityCheck,
    private readonly outcome: DeployOutcome,
    private readonly lock: PrototypeLock,
  ) {}

  /** UC-01. Throws `CheckFailedException` (422) and nothing is stored when SVC-01 fails. */
  async createPrototype(subdomain: string, input: UploadInput): Promise<DeployResult> {
    const steps = new StepLog();
    await this.check(input, await this.subdomains.check(subdomain));
    steps.ok(STEP.check);

    // Locked before it exists, so no other change gets to it before the deployment ends.
    const prototypeId = randomUUID();
    return this.lock.run(prototypeId, input.signal, async () => {
      await this.createActive(prototypeId, subdomain, input.user.login);
      const target: UploadTarget = {
        action: 'NOVY_PROTOTYP',
        prototypeId,
        subdomain,
        versionNumber: 1,
        currentVersionNumber: 1,
      };
      return this.deployUpload(target, null, input, steps);
    });
  }

  /** UC-02. 404 for a prototype that is not active; the subdomain is not checked, it stays. */
  async uploadVersion(prototypeId: string, input: UploadInput): Promise<DeployResult> {
    const steps = new StepLog();
    const { subdomain } = await this.findActive(prototypeId);
    await this.check(input, []);
    steps.ok(STEP.check);

    return this.lock.run(prototypeId, input.signal, async () => {
      const { versionNumber, previousNumber } = await this.reserveVersionNumber(prototypeId);
      const target: UploadTarget = {
        action: 'NOVA_VERZE',
        prototypeId,
        subdomain,
        versionNumber,
        currentVersionNumber: versionNumber,
      };
      return this.deployUpload(target, previousNumber, input, steps);
    });
  }

  /**
   * UC-03. 404 for a prototype that is not active or a version that does not exist, 409 when the
   * version is current already. Only the pointer changes, no file is copied (FR-11, NFR-06).
   */
  async setCurrentVersion(
    prototypeId: string,
    versionNumber: number,
    input: DeployInput,
  ): Promise<DeployResult> {
    if (!UUID.test(prototypeId)) throw prototypeNotFound();
    return this.lock.run(prototypeId, input.signal, async () => {
      const prototype = await this.findActive(prototypeId, changeUnavailable);
      const version = await this.findVersion(prototypeId, versionNumber);
      if (version.id === prototype.currentVersionId)
        throw new ConflictException({ message: `Verze ${versionNumber} už je aktuální.` });

      const { subdomain, currentVersionId: previousId } = prototype;
      const target = {
        action: 'NAVRAT_VERZE' as const,
        prototypeId,
        subdomain,
        versionNumber,
        currentVersionNumber: versionNumber,
      };
      const steps = new StepLog();
      const previousNumber = prototype.currentVersion?.number ?? null;
      let moved = false;
      const failed = (error: string) =>
        this.outcome.fail(
          { ...target, currentVersionNumber: previousNumber },
          steps,
          input.user,
          error,
          // Also after a failed change: writing the same pointer again does no harm.
          async () => {
            try {
              await this.pointAt(prototypeId, previousId);
            } catch (e) {
              throw new RestoreError([e], moved ? versionNumber : previousNumber);
            }
          },
        );

      try {
        const fault =
          input.simulate === 'CHYBA_ZAPISU' ? { kind: 'write' as const, prototypeId } : null;
        await this.faults.during(fault, async () => {
          this.faults.throwIfActive({ kind: 'write', prototypeId });
          await this.pointAt(prototypeId, version.id);
          moved = true;
        });
        steps.ok(STEP.setCurrent, `Verze ${versionNumber}`);
      } catch (e) {
        this.logger.warn(
          oneLine(`SVC-03 of ${prototypeId} v${versionNumber}: ${describeError(e, [])}`),
        );
        steps.failed(STEP.setCurrent, 'Změna aktuální verze v databázi selhala.');
        // SVC-03: a failed change counts as a failed test, SVC-05 is not called.
        return failed('Vybranou verzi se nepodařilo nastavit jako aktuální.');
      }

      const indexSha256 = await this.indexSha256({ prototypeId, versionNumber });
      if (indexSha256 === null) {
        steps.failed(STEP.test, 'index.html verze nejde přečíst z úložiště');
        return failed('Soubor index.html vybrané verze se nepodařilo přečíst z úložiště.');
      }
      return this.testAndFinish(target, input, steps, indexSha256, version.description, failed);
    });
  }

  /**
   * UC-04. Files first, then the state, so a prototype that is `SMAZANY` never has files left. 404
   * for a prototype that is not active; a failure keeps it `AKTIVNI` and the user repeats it (4a).
   */
  async deletePrototype(prototypeId: string, input: DeployInput): Promise<DeployResult> {
    if (!UUID.test(prototypeId)) throw prototypeNotFound();
    return this.lock.run(prototypeId, input.signal, async () => {
      const { subdomain, currentVersion } = await this.findActive(prototypeId, changeUnavailable);
      const target = {
        action: 'SMAZANI' as const,
        prototypeId,
        subdomain,
        versionNumber: null,
        currentVersionNumber: null,
      };
      const steps = new StepLog();

      let removed = false;
      try {
        const fault =
          input.simulate === 'CHYBA_MAZANI' ? { kind: 'delete' as const, prototypeId } : null;
        await this.faults.during(fault, () => this.storage.deletePrefix(prototypeId));
        removed = true;
        await this.prisma.prototype.update({
          where: { id: prototypeId },
          data: { state: 'SMAZANY', deletedAt: new Date() },
        });
      } catch (e) {
        this.logger.warn(oneLine(`SVC-04 of ${prototypeId}: ${describeError(e, [])}`));
        steps.failed(
          STEP.delete,
          removed
            ? 'Změna stavu prototypu v databázi selhala.'
            : 'Mazání souborů v úložišti selhalo.',
        );
        return this.outcome.failDeletion(
          { ...target, currentVersionNumber: currentVersion?.number ?? null },
          steps,
          input.user,
          'Prototyp se nepodařilo smazat. Zkuste smazání zopakovat.',
        );
      }
      steps.ok(STEP.delete);
      return this.outcome.succeed(target, steps, input.user, null);
    });
  }

  /** SVC-01 for the archive, after the subdomain errors so they come first. */
  private async check(input: UploadInput, subdomainErrors: CheckError[]): Promise<void> {
    const archive =
      input.archivePath === null
        ? { errors: [this.archives.tooLarge()], total: 1 }
        : await this.archives.evaluate(
            input.archivePath,
            MAX_CHECK_ERRORS - subdomainErrors.length,
          );
    const errors = [...subdomainErrors, ...archive.errors];
    if (errors.length)
      throw new CheckFailedException(errors, subdomainErrors.length + archive.total);
  }

  /** An active prototype with its current version; `unavailable` (503) when the database fails. */
  private async findActive(prototypeId: string, unavailable = checkUnavailable) {
    // Postgres rejects a malformed uuid with an error, the client only needs to know it is not there.
    if (!UUID.test(prototypeId)) throw prototypeNotFound();
    let prototype;
    try {
      prototype = await this.prisma.prototype.findFirst({
        where: { id: prototypeId, state: 'AKTIVNI' },
        include: { currentVersion: { select: { number: true } } },
      });
    } catch (e) {
      this.logger.error(oneLine(`Prototype lookup failed: ${describeError(e, [])}`));
      throw unavailable();
    }
    if (!prototype) throw prototypeNotFound();
    return prototype;
  }

  private async findVersion(prototypeId: string, versionNumber: number) {
    let version = null;
    if (versionNumber <= MAX_VERSION_NUMBER)
      try {
        version = await this.prisma.version.findUnique({
          where: { prototypeId_number: { prototypeId, number: versionNumber } },
          select: { id: true, description: true },
        });
      } catch (e) {
        this.logger.error(oneLine(`Version lookup failed: ${describeError(e, [])}`));
        throw changeUnavailable();
      }
    if (!version) throw new NotFoundException({ message: `Verze ${versionNumber} neexistuje.` });
    return version;
  }

  /** Committed at once, the availability check reads the pointer through another connection. */
  private async pointAt(prototypeId: string, versionId: string | null): Promise<void> {
    await this.prisma.prototype.update({
      where: { id: prototypeId },
      data: { currentVersionId: versionId },
    });
  }

  /** What SVC-05 expects of a stored version, `null` when it cannot be read. */
  private async indexSha256(ref: VersionRef): Promise<string | null> {
    try {
      const file = await this.storage.read(ref, 'index.html');
      if (!file) return null;
      const hash = createHash('sha256');
      for await (const chunk of file.body) hash.update(chunk as Buffer);
      return hash.digest('hex');
    } catch (e) {
      this.logger.warn(
        oneLine(`index.html of ${ref.prototypeId} v${ref.versionNumber}: ${describeError(e, [])}`),
      );
      return null;
    }
  }

  /** SVC-02 starts by founding the prototype. A concurrent upload may have taken the subdomain. */
  private async createActive(id: string, subdomain: string, login: string): Promise<void> {
    try {
      await this.prisma.prototype.create({
        data: { id, subdomain, createdBy: login, lastVersionNumber: 1 },
        select: { id: true },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new CheckFailedException([subdomainTaken()]);
      throw e;
    }
  }

  /**
   * The number never goes down, not even when the version fails (FR-08). `previousNumber` is read
   * under the lock, a change before it may have moved the pointer since the lookup.
   */
  private async reserveVersionNumber(
    prototypeId: string,
  ): Promise<{ versionNumber: number; previousNumber: number | null }> {
    try {
      const { lastVersionNumber, currentVersion } = await this.prisma.prototype.update({
        where: { id: prototypeId, state: 'AKTIVNI' },
        data: { lastVersionNumber: { increment: 1 } },
        select: { lastVersionNumber: true, currentVersion: { select: { number: true } } },
      });
      return { versionNumber: lastVersionNumber, previousNumber: currentVersion?.number ?? null };
    } catch (e) {
      // Deleted since the lookup.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025')
        throw prototypeNotFound();
      throw e;
    }
  }

  /**
   * SVC-02, SVC-05 and the end branches. `previousNumber` is what the subdomain served before,
   * it serves it again after a failure.
   */
  private async deployUpload(
    target: UploadTarget,
    previousNumber: number | null,
    input: UploadInput,
    steps: StepLog,
  ): Promise<DeployResult> {
    const { prototypeId, versionNumber } = target;
    const saved: Saved = { keys: [], versionId: null, previousVersionId: null };
    const failed = (error: string) =>
      this.outcome.fail(
        { ...target, currentVersionNumber: previousNumber },
        steps,
        input.user,
        error,
        () => this.restoreUpload(target, saved, previousNumber),
      );

    let indexSha256: string;
    try {
      const fault =
        input.simulate === 'CHYBA_ZAPISU' ? { kind: 'write' as const, prototypeId } : null;
      ({ indexSha256 } = await this.faults.during(fault, () =>
        this.save({ prototypeId, versionNumber }, input, saved),
      ));
      const files = saved.keys.length;
      steps.ok(
        STEP.save,
        `Verze ${versionNumber}, ${countNumber.format(files)} ${plural(files, 'soubor', 'soubory', 'souborů')}`,
      );
    } catch (e) {
      this.logger.warn(
        oneLine(`SVC-02 of ${prototypeId} v${versionNumber}: ${describeError(e, [])}`),
      );
      const detail =
        e instanceof ArchiveDataError
          ? e.message
          : e instanceof StorageWriteError
            ? STORAGE_WRITE_FAILED
            : VERSION_RECORD_FAILED;
      steps.failed(STEP.save, detail);
      // SVC-02: a failed save counts as a failed test, SVC-05 is not called. The history and the
      // e-mail say what failed (SVC-02 "s popisem chyby zápisu").
      return failed(`${SAVE_FAILED} ${detail}`);
    }

    return this.testAndFinish(target, input, steps, indexSha256, input.description, failed);
  }

  /** SVC-05, then SVC-08 and SVC-09, or the failure branch `failed` leads to. */
  private async testAndFinish(
    target: DeployTarget,
    input: DeployInput,
    steps: StepLog,
    indexSha256: string,
    description: string | null,
    failed: (error: string) => Promise<DeployResult>,
  ): Promise<DeployResult> {
    const { subdomain } = target;
    const unavailable =
      input.simulate === 'NEDOSTUPNOST' ? { kind: 'serving' as const, subdomain } : null;
    const result = await this.faults.during(unavailable, () =>
      this.availability.check(subdomain, indexSha256),
    );
    if (!result.ok) {
      steps.failed(STEP.test, result.detail);
      return failed(result.error);
    }
    steps.ok(STEP.test, result.detail);
    return this.outcome.succeed(target, steps, input.user, description);
  }

  /**
   * Streams the files of the checked archive to `<id>/v<n>/`, then founds the version and makes it
   * current. Fills `saved` as it goes, also when it throws. Returns the SHA-256 of `index.html`.
   */
  private async save(
    ref: VersionRef,
    input: UploadInput,
    saved: Saved,
  ): Promise<{ indexSha256: string }> {
    const tally: Tally = { bytes: 0, indexSha256: null, fault: null };
    const archive = await ZipArchive.open(input.archivePath!);
    try {
      // Read the same way as the check: entries past the count of the end record stay unseen.
      const entries = await archive.readEntries();
      saved.keys = await this.storage.writeFiles(ref, this.archiveFiles(archive, entries, tally));
    } catch (e) {
      if (e instanceof StorageWriteError) saved.keys = e.writtenKeys;
      throw tally.fault ?? e;
    } finally {
      archive.close();
    }
    if (tally.indexSha256 === null) throw new ArchiveDataError('V archivu chybí index.html.');

    const { prototypeId, versionNumber } = ref;
    const versionId = randomUUID();
    saved.previousVersionId = await this.prisma.$transaction(async (tx) => {
      const { currentVersionId } = await tx.prototype.findUniqueOrThrow({
        where: { id: prototypeId },
        select: { currentVersionId: true },
      });
      await tx.version.create({
        data: {
          id: versionId,
          prototypeId,
          number: versionNumber,
          storagePath: versionPrefix(ref),
          description: input.description,
          sizeBytes: BigInt(tally.bytes),
          fileCount: saved.keys.length,
          uploadedBy: input.user.login,
        },
      });
      await tx.prototype.update({
        where: { id: prototypeId },
        data: { currentVersionId: versionId },
      });
      return currentVersionId;
    });
    saved.versionId = versionId;
    return { indexSha256: tally.indexSha256 };
  }

  /**
   * One stream per file, never the whole archive in memory or on disk. Counts the bytes really
   * extracted against the limit (the check only knows the declared sizes) and hashes `index.html`.
   */
  private async *archiveFiles(
    archive: ZipArchive,
    entries: ArchiveEntry[],
    tally: Tally,
  ): AsyncGenerator<FileToWrite> {
    const limit = this.config.maxArchiveBytes;
    const tooLarge = this.archives.tooLarge().message;
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const hash = entry.key === 'index.html' ? createHash('sha256') : null;
      const meter = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          tally.bytes += chunk.length;
          if (tally.bytes > limit) {
            tally.fault = new ArchiveDataError(tooLarge);
            return done(tally.fault);
          }
          hash?.update(chunk);
          done(null, chunk);
        },
        flush(done) {
          if (hash) tally.indexSha256 = hash.digest('hex');
          done();
        },
      });
      // A source error (data not matching the declared size) destroys the meter, the storage fails
      // the put. Once the storage has destroyed the meter, the source only fails as a consequence.
      const source = await archive.openReadStream(entry);
      source.once('error', (e) => {
        if (!meter.destroyed)
          tally.fault ??= new ArchiveDataError(`Soubor ${entry.path} v archivu je poškozený.`, {
            cause: e,
          });
      });
      pipeline(source, meter, () => undefined);
      yield { path: entry.key, body: meter, size: entry.size };
    }
  }

  /**
   * SVC-06 for an upload, in the order that keeps the visitors served (SVC-06 table). A failed step
   * does not stop the others, except that a version still served keeps its record and files.
   */
  private async restoreUpload(
    target: UploadTarget,
    saved: Saved,
    previousNumber: number | null,
  ): Promise<void> {
    const { prototypeId: id } = target;
    const { versionId } = saved;
    const errors: unknown[] = [];
    const attempt = async (step: () => Promise<unknown>): Promise<boolean> => {
      try {
        await step();
        return true;
      } catch (e) {
        errors.push(e);
        return false;
      }
    };

    const isNew = target.action === 'NOVY_PROTOTYP';
    const released = isNew
      ? await attempt(() =>
          this.prisma.prototype.update({
            where: { id },
            data: { state: 'SMAZANY', deletedAt: new Date(), currentVersionId: null },
          }),
        )
      : versionId === null || (await attempt(() => this.pointAt(id, saved.previousVersionId)));
    const newServed = versionId !== null && !released;
    if (!newServed) {
      if (versionId) await attempt(() => this.prisma.version.delete({ where: { id: versionId } }));
      if (saved.keys.length) await attempt(() => this.storage.deleteKeys(id, saved.keys));
    }
    if (errors.length)
      throw new RestoreError(
        errors,
        newServed ? target.versionNumber : isNew ? null : previousNumber,
      );
  }
}
