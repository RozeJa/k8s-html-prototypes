import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import type { Action } from '../generated/prisma/enums';
import { ACTION_LABELS, describeError, oneLine, type NotificationResult } from './notification';

/** Deletion has no availability test and sends no e-mail (SVC-04, FR-15). */
export type FailedAction = Exclude<Action, 'SMAZANI'>;

/**
 * SVC-07. `url` is the prototype address, `https://<sub>.<doména>/`, `null` when nothing is served
 * there, i.e. a new prototype was not created.
 */
export interface FailureEmail {
  to: string;
  subdomain: string;
  action: FailedAction;
  versionNumber: number;
  error: string;
  url: string | null;
}

const SEND_FAILED = 'E-mail o chybě se autorovi nepodařilo odeslat.';
const NO_RECIPIENT = 'E-mail o chybě nešel odeslat, autor změny nemá v přihlášení e-mail.';
const BAD_RECIPIENT = 'E-mail o chybě nešel odeslat, e-mail autora změny není jedna platná adresa.';

/** One bare address. Nodemailer would read a comma or semicolon as a list and CR/LF as a header. */
const SINGLE_ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+$/;

@Injectable()
export class EmailNotifier {
  private readonly logger = new Logger(EmailNotifier.name);
  private readonly transport: Transporter | null;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    const { host, port, secure, user, password } = config.smtp;
    // Without requireTLS a man in the middle strips STARTTLS from EHLO and gets the password in plain.
    this.transport = host
      ? createTransport({
          host,
          port,
          secure,
          requireTLS: !secure && !!user,
          auth: user ? { user, pass: password ?? '' } : undefined,
        })
      : null;
  }

  /** Never throws, the outcome of the change must not depend on the e-mail. */
  async sendFailure(email: FailureEmail): Promise<NotificationResult> {
    const facts = [
      `Subdoména: ${email.subdomain}`,
      `Akce: ${ACTION_LABELS[email.action]}`,
      `Verze: ${email.versionNumber}`,
      email.url ? `Odkaz: ${email.url}` : 'Prototyp nevznikl, na subdoméně nic neběží.',
      `Popis chyby: ${email.error}`,
    ];
    const logLine = oneLine(`[EMAIL] Komu: ${email.to || '(bez e-mailu)'}, ${facts.join(', ')}`);

    if (!this.transport) {
      this.logger.log(logLine);
      return { status: 'LOGGED' };
    }
    if (!email.to) {
      this.logger.warn(logLine);
      return { status: 'FAILED', error: NO_RECIPIENT };
    }
    if (!SINGLE_ADDRESS.test(email.to)) {
      this.logger.warn(oneLine(`${BAD_RECIPIENT} ${logLine}`));
      return { status: 'FAILED', error: BAD_RECIPIENT };
    }

    try {
      await this.transport.sendMail({
        from: this.config.smtp.from ?? undefined,
        to: email.to,
        subject: `Nasazení prototypu ${email.subdomain} se nepovedlo`,
        text: `Dobrý den,\n\nnasazení prototypu se nepovedlo.\n\n${facts.join('\n')}\n`,
        // Idle timeouts alone let a slow server stretch the send without end, abort also closes it.
        signal: AbortSignal.timeout(this.config.notificationTimeoutMs),
      });
      return { status: 'SENT' };
    } catch (error) {
      const reason = describeError(error, [this.config.smtp.password]);
      this.logger.warn(oneLine(`${SEND_FAILED} ${reason} ${logLine}`));
      return { status: 'FAILED', error: SEND_FAILED };
    }
  }
}
