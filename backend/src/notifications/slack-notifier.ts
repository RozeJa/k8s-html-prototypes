import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import { ACTION_LABELS, describeError, oneLine, type NotificationResult } from './notification';

/**
 * SVC-09, content per action. `description` of a return is the one of the selected version.
 * A deleted prototype has no address, so its message carries the subdomain instead.
 */
export type SlackMessage =
  | {
      action: 'NOVY_PROTOTYP' | 'NOVA_VERZE' | 'NAVRAT_VERZE';
      url: string;
      versionNumber: number;
      description: string | null;
      author: string;
    }
  | { action: 'SMAZANI'; subdomain: string; author: string };

/** Slack control characters, otherwise a description could post `<!channel>` or a forged link. */
const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Czech text per the SVC-09 table, the action is the heading. */
function format(message: SlackMessage): string {
  const heading = `*${ACTION_LABELS[message.action]}*`;
  const author = `Autor: ${escape(message.author)}`;
  if (message.action === 'SMAZANI')
    return [heading, `Subdoména: ${escape(message.subdomain)}`, author].join('\n');

  const description = message.description ? escape(message.description) : '(bez popisu)';
  const isReturn = message.action === 'NAVRAT_VERZE';
  return [
    heading,
    `Odkaz: ${message.url}`,
    isReturn ? `Aktuální je verze ${message.versionNumber}` : `Verze: ${message.versionNumber}`,
    author,
    `${isReturn ? 'Popis verze' : 'Popis změny'}: ${description}`,
  ].join('\n');
}

@Injectable()
export class SlackNotifier {
  private readonly logger = new Logger(SlackNotifier.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** Never throws, the outcome of the change must not depend on Slack. */
  async send(message: SlackMessage): Promise<NotificationResult> {
    const text = format(message);
    const webhook = this.config.slackWebhookUrl;
    if (!webhook) {
      this.logger.log(oneLine(`[SLACK] ${text}`));
      return { status: 'LOGGED' };
    }

    const timeoutMs = this.config.notificationTimeoutMs;
    let error: string;
    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      await res.body?.cancel();
      if (res.ok) return { status: 'SENT' };
      error = `Zprávu do Slacku se nepodařilo odeslat, webhook vrátil HTTP ${res.status}.`;
      this.logger.warn(error);
    } catch (e) {
      const timedOut = e instanceof Error && e.name === 'TimeoutError';
      error = timedOut
        ? `Slack neodpověděl do ${timeoutMs} ms, zpráva nebyla odeslána.`
        : 'Zprávu do Slacku se nepodařilo odeslat.';
      this.logger.warn(oneLine(`${error} ${describeError(e, [webhook])}`));
    }
    return { status: 'FAILED', error };
  }
}
