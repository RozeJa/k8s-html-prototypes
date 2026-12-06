/** Thousands separated by a no-break space, as in Czech typography. */
export const countNumber = new Intl.NumberFormat('cs-CZ');

/** Czech plural form: 1, 2-4, everything else (`1 soubor`, `3 soubory`, `5 souborů`). */
export function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one;
  return count >= 2 && count <= 4 ? few : many;
}
