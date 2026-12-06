import type { HistoryQuery } from '../api/types';

/** Období jako hodnoty polí `type="date"` (`2026-11-30`), prázdné pole = bez hranice. */
export interface Period {
  from: string;
  to: string;
}

export interface MonthOption {
  /** `2026-11` */
  value: string;
  label: string;
  period: Period;
}

const monthName = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric' });

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

const dayOf = (date: Date) =>
  `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Půlnoc dne v místním čase, `shift` dní později. Kalendářní den, ne 24 h: přechod času. */
function midnight(day: string, shift = 0): Date {
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(0);
  // setFullYear, protože konstruktor Date čte roky 0 až 99 jako 1900 až 1999.
  result.setFullYear(year, month - 1, date + shift);
  result.setHours(0, 0, 0, 0);
  return result;
}

function monthOption(year: number, month: number): MonthOption {
  const first = new Date(year, month, 1);
  const label = monthName.format(first);
  return {
    value: `${pad(first.getFullYear(), 4)}-${pad(first.getMonth() + 1)}`,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    period: { from: dayOf(first), to: dayOf(new Date(year, month + 1, 0)) },
  };
}

/** Aktuální měsíc v místním čase a `count - 1` předchozích, od nejnovějšího. */
export function recentMonths(now: Date, count: number): MonthOption[] {
  return Array.from({ length: count }, (_, i) =>
    monthOption(now.getFullYear(), now.getMonth() - i),
  );
}

/** Měsíc, kterému období přesně odpovídá. */
export function monthOf(period: Period, months: MonthOption[]): MonthOption | undefined {
  return months.find((m) => m.period.from === period.from && m.period.to === period.to);
}

export const isInverted = ({ from, to }: Period) => !!from && !!to && from > to;

/** Chromium hlásí hodnotu pole data po každé číslici roku (0002, 0020, 0202), takový rok je rozepsaný. */
export const isUnfinished = ({ from, to }: Period) =>
  [from, to].some((day) => !!day && parseInt(day, 10) < 1000);

/** Hranice pro `GET /api/history`: den „do“ patří do období celý, `to` je půlnoc dne po něm. */
export function periodQuery({ from, to }: Period): Pick<HistoryQuery, 'from' | 'to'> {
  return {
    from: from ? midnight(from).toISOString() : undefined,
    to: to ? midnight(to, 1).toISOString() : undefined,
  };
}
