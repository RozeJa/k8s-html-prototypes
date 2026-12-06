const dateTime = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  // Hodiny se dvěma číslicemi, aby časy v mono sloupci lícovaly.
  hour: '2-digit',
  minute: '2-digit',
});

const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1, useGrouping: false });

// Počty dělí tisíce U+00A0 stejně jako souhrn chyb z backendu, velikosti souboru ne.
const countFormat = new Intl.NumberFormat('cs-CZ');

const pluralRules = new Intl.PluralRules('cs-CZ');

const sizeUnits = ['B', 'kB', 'MB', 'GB'];

/** ISO čas na `1. 11. 2026 14:05` (`09:05`) v místním čase. */
export function formatDateTime(iso: string): string {
  // ICU v některých prohlížečích vkládá nezlomitelné mezery, design počítá s obyčejnými.
  return dateTime.format(new Date(iso)).replace(/\s/g, ' ');
}

/** Bajty na `12,4 MB`. */
export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  // Jednotka až po zaokrouhlení na desetiny, jinak by 1023,99 kB vyšlo jako „1024 kB“.
  while (Math.round(value * 10) / 10 >= 1024 && unit < sizeUnits.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${number.format(value)} ${sizeUnits[unit]}`;
}

/** Počet s českým tvarem: `plural(4, 'změna', 'změny', 'změn')` -> `4 změny`, `1 000 změn`. */
export function plural(count: number, one: string, few: string, many: string): string {
  const category = pluralRules.select(count);
  const word = category === 'one' ? one : category === 'few' ? few : many;
  return `${countFormat.format(count)} ${word}`;
}

/** Milisekundy na `m:ss`, např. `1:05`. */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
