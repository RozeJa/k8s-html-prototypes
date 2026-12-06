import { NotFoundException } from '@nestjs/common';
import type { HistoryEntry } from '../generated/prisma/client';
import type { HistoryEntryItem } from './api.types';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Same text as the FE mock, the detail page shows it. */
export const prototypeNotFound = () => new NotFoundException({ message: 'Prototyp neexistuje.' });

export const prototypeUrl = (subdomain: string, domain: string) =>
  `https://${subdomain}.${domain}/`;

/** Code point order: the database collation would put `demo1` before `demo-b`. */
export const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const historyEntryItem = (e: HistoryEntry): HistoryEntryItem => ({
  id: e.id,
  time: e.time.toISOString(),
  user: e.user,
  prototypeId: e.prototypeId,
  subdomain: e.subdomain,
  action: e.action,
  versionNumber: e.versionNumber,
  outcome: e.outcome,
  error: e.error,
});

/** Newest first, the id only makes entries with the same time stable. */
export const newestFirst = [{ time: 'desc' as const }, { id: 'desc' as const }];
