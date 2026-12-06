import { isNativeError } from 'node:util/types';
import type { Action } from '../generated/prisma/enums';

/**
 * `SENT` delivered, `LOGGED` the channel is not configured and the message went only to the log,
 * `FAILED` not delivered, `error` is a Czech message for the deploy step without any secret.
 */
export type NotificationResult =
  { status: 'SENT' } | { status: 'LOGGED' } | { status: 'FAILED'; error: string };

/** Same labels as `frontend/src/labels.ts`. */
export const ACTION_LABELS: Record<Action, string> = {
  NOVY_PROTOTYP: 'Nový prototyp',
  NOVA_VERZE: 'Nová verze',
  NAVRAT_VERZE: 'Návrat na verzi',
  SMAZANI: 'Smazání',
};

/** One log record per message, so a multi-line description does not split it. */
export const oneLine = (text: string): string => text.replace(/\s*[\r\n\u2028\u2029]\s*/g, ' / ');

/**
 * Message and cause of a failure for the log. Secrets are cut out, because undici puts the whole
 * URL into some messages and the webhook URL carries the token.
 */
export function describeError(error: unknown, secrets: (string | null)[]): string {
  // isNativeError, because undici errors come from another realm under Jest. A refused dual-stack
  // connect is an AggregateError with an empty message, the reasons are in `errors`.
  const describe = (e: unknown): string => {
    if (!isNativeError(e)) return String(e);
    const errors: unknown = (e as Partial<AggregateError>).errors;
    const inner = Array.isArray(errors) ? ` [${errors.map(describe).join('; ')}]` : '';
    return `${e.name}: ${e.message}${inner}${e.cause ? ` (${describe(e.cause)})` : ''}`;
  };
  return secrets.reduce<string>(
    (text, secret) => (secret ? text.split(secret).join('***') : text),
    describe(error),
  );
}
