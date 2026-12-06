import type { Step, StepName } from '../api/api.types';
import type { NotificationResult } from '../notifications/notification';

/** BPMN task names as `docs/api.md` lists them. */
export const STEP = {
  check: 'Zkontrolovat archiv a subdoménu',
  save: 'Uložit archiv jako novou verzi',
  setCurrent: 'Nastavit vybranou verzi jako aktuální',
  delete: 'Smazat prototyp a uvolnit subdoménu',
  test: 'Otestovat dostupnost na subdoméně',
  restore: 'Obnovit předchozí stav a zapsat chybu do historie',
  email: 'Poslat e-mail o chybě autorovi změny',
  history: 'Zapsat změnu do historie nasazení',
  slack: 'Odeslat notifikaci do Slacku',
} as const satisfies Record<string, StepName>;

/** `DeployResult.steps` in the order the BPMN tasks ran. A failed step always says why. */
export class StepLog {
  readonly steps: Step[] = [];

  ok(name: StepName, detail: string | null = null): void {
    this.steps.push({ name, status: 'OK', detail });
  }

  failed(name: StepName, detail: string): void {
    this.steps.push({ name, status: 'CHYBA', detail });
  }

  /** A message only logged because the channel is not configured still counts as done. */
  notified(name: StepName, result: NotificationResult): void {
    if (result.status === 'FAILED') this.failed(name, result.error);
    else this.ok(name);
  }
}
