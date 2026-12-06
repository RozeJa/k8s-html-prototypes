import { Inject, Injectable, Logger } from '@nestjs/common';
import { prototypeUrl } from '../api/api.mappers';
import type { DeployResult, Outcome } from '../api/api.types';
import type { SessionUser } from '../auth/request';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { PrismaClient } from '../generated/prisma/client';
import { EmailNotifier, type FailedAction } from '../notifications/email-notifier';
import { describeError, oneLine } from '../notifications/notification';
import { SlackNotifier } from '../notifications/slack-notifier';
import type { DeployTarget } from './deploy.types';
import { STEP, type StepLog } from './step-log';

export const HISTORY_FAILED = 'Záznam v historii se nepodařilo zapsat.';
const RESTORE_FAILED = 'Obnovení předchozího stavu se nepodařilo, stav opraví správce.';

/** SVC-06 did not get everything done; `currentVersionNumber` is what the subdomain serves now. */
export class RestoreError extends AggregateError {
  constructor(
    errors: unknown[],
    readonly currentVersionNumber: number | null,
  ) {
    super(errors, 'Obnovení předchozího stavu selhalo');
    this.name = 'RestoreError';
  }
}

/** The end branches of the BPMN model, shared by every action. */
@Injectable()
export class DeployOutcome {
  private readonly logger = new Logger(DeployOutcome.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaClient,
    private readonly email: EmailNotifier,
    private readonly slack: SlackNotifier,
  ) {}

  /**
   * SVC-08 and SVC-09. Neither can undo the change: a failed history entry is a warning, a failed
   * Slack message a failed step. `description` is the one Slack shows (of the selected version
   * for a return).
   */
  async succeed(
    target: DeployTarget,
    steps: StepLog,
    user: SessionUser,
    description: string | null,
  ): Promise<DeployResult> {
    const warnings: string[] = [];
    if (await this.record(target, user, 'USPECH', null)) steps.ok(STEP.history);
    else {
      steps.failed(STEP.history, HISTORY_FAILED);
      warnings.push(HISTORY_FAILED);
    }
    const { action, subdomain, versionNumber } = target;
    // The login is what history and the UI show, the name alone would not find the entry.
    const author =
      user.name && user.name !== user.login ? `${user.name} (${user.login})` : user.login;
    const sent = await this.slack.send(
      action === 'SMAZANI'
        ? { action, subdomain, author }
        : { action, url: this.url(subdomain), versionNumber: versionNumber!, description, author },
    );
    steps.notified(STEP.slack, sent);
    return this.result(target, steps, 'USPECH', null, warnings);
  }

  /**
   * SVC-06 and SVC-07. `restore` undoes what the action did (SVC-06 table); its failure is logged
   * and added to `error`, and the e-mail goes out anyway. A `RestoreError` corrects what the result
   * says the subdomain serves.
   */
  async fail(
    target: DeployTarget & { action: FailedAction; versionNumber: number },
    steps: StepLog,
    user: SessionUser,
    error: string,
    restore: () => Promise<void>,
  ): Promise<DeployResult> {
    const problems: string[] = [];
    try {
      await restore();
    } catch (e) {
      this.logger.error(
        oneLine(
          `SVC-06 of ${target.action} ${target.prototypeId} v${target.versionNumber}: ${describeError(e, [])}`,
        ),
      );
      if (e instanceof RestoreError)
        target = { ...target, currentVersionNumber: e.currentVersionNumber };
      error = `${error} ${RESTORE_FAILED}`;
      problems.push(RESTORE_FAILED);
    }
    const warnings: string[] = [];
    if (!(await this.record(target, user, 'NEUSPECH', error))) {
      problems.push(HISTORY_FAILED);
      warnings.push(HISTORY_FAILED);
    }
    if (problems.length) steps.failed(STEP.restore, problems.join(' '));
    else steps.ok(STEP.restore);

    const { action, subdomain, versionNumber } = target;
    const sent = await this.email.sendFailure({
      to: user.email,
      subdomain,
      action,
      versionNumber,
      error,
      url: this.servedUrl(target),
    });
    steps.notified(STEP.email, sent);
    return this.result(target, steps, 'NEUSPECH', error, warnings);
  }

  /**
   * The failure branch of SVC-04 the portal adds: only the `NEUSPECH` entry, SVC-06 and SVC-07 are
   * not called. A failed entry is a warning, there is no history step to fail.
   */
  async failDeletion(
    target: DeployTarget,
    steps: StepLog,
    user: SessionUser,
    error: string,
  ): Promise<DeployResult> {
    const recorded = await this.record(target, user, 'NEUSPECH', error);
    return this.result(target, steps, 'NEUSPECH', error, recorded ? [] : [HISTORY_FAILED]);
  }

  /** Append-only (NFR-05). `false` when the entry could not be written, the reason is logged. */
  private async record(
    target: DeployTarget,
    user: SessionUser,
    outcome: Outcome,
    error: string | null,
  ): Promise<boolean> {
    const { prototypeId, subdomain, action, versionNumber } = target;
    try {
      await this.prisma.historyEntry.create({
        data: { user: user.login, prototypeId, subdomain, action, versionNumber, outcome, error },
      });
      return true;
    } catch (e) {
      this.logger.error(
        oneLine(`History entry ${action} ${outcome} of ${prototypeId}: ${describeError(e, [])}`),
      );
      return false;
    }
  }

  private url(subdomain: string): string {
    return prototypeUrl(subdomain, this.config.prototypeDomain);
  }

  // Nothing is served without a current version, a failed new prototype has no address.
  private servedUrl({ subdomain, currentVersionNumber }: DeployTarget): string | null {
    return currentVersionNumber === null ? null : this.url(subdomain);
  }

  private result(
    target: DeployTarget,
    steps: StepLog,
    outcome: Outcome,
    error: string | null,
    warnings: string[],
  ): DeployResult {
    const { action, prototypeId, subdomain, versionNumber, currentVersionNumber } = target;
    return {
      outcome,
      action,
      prototypeId,
      subdomain,
      url: this.servedUrl(target),
      versionNumber,
      currentVersionNumber,
      error,
      warnings,
      steps: steps.steps,
    };
  }
}
