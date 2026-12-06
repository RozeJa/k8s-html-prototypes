import type { Action, Outcome } from './api/types';

export const actionLabels: Record<Action, string> = {
  NOVY_PROTOTYP: 'Nový prototyp',
  NOVA_VERZE: 'Nová verze',
  NAVRAT_VERZE: 'Návrat na verzi',
  SMAZANI: 'Smazání',
};

export const outcomeLabels: Record<Outcome, string> = {
  USPECH: 'úspěch',
  NEUSPECH: 'neúspěch',
};
