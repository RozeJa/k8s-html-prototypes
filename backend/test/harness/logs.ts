import { Logger } from '@nestjs/common';
import { inspect } from 'node:util';

const LEVELS = ['log', 'error', 'warn', 'debug', 'verbose', 'fatal'] as const;

export interface LogEntry {
  level: (typeof LEVELS)[number];
  /** All arguments of one call, errors with stack, cause and own properties. */
  text: string;
}

export interface CapturedLogs {
  entries: LogEntry[];
  /** Everything logged, for checks that a secret appears nowhere. */
  all(): string;
  /** Entries logged as `warn` or `error`. */
  problems(): LogEntry[];
}

/**
 * Silences and records everything logged through Nest `Logger`, instance and static calls.
 * Restored by `jest.restoreAllMocks()`.
 */
export function captureLogs(): CapturedLogs {
  const entries: LogEntry[] = [];
  const record =
    (level: LogEntry['level']) =>
    (...args: unknown[]) => {
      const text = args
        .map((arg) => (typeof arg === 'string' ? arg : inspect(arg, { depth: 6 })))
        .join(' ');
      entries.push({ level, text });
    };
  for (const level of LEVELS) {
    jest.spyOn(Logger.prototype, level).mockImplementation(record(level));
    jest.spyOn(Logger, level).mockImplementation(record(level));
  }
  return {
    entries,
    all: () => entries.map((e) => e.text).join('\n'),
    problems: () => entries.filter((e) => e.level === 'warn' || e.level === 'error'),
  };
}
