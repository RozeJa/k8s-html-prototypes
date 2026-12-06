// Response types of the read API, exactly as in docs/api.md. Change only together with the contract.

export type Login = string;

export interface ConfigResponse {
  domain: string;
  portalHost: string;
  maxDescriptionLength: number;
  maxArchiveBytes: number;
  demoFaults: boolean;
}

export interface CurrentVersionSummary {
  number: number;
  uploadedBy: Login;
  uploadedAt: string;
}

export interface PrototypeListItem {
  id: string;
  subdomain: string;
  url: string;
  currentVersion: CurrentVersionSummary | null;
}

export interface VersionItem {
  number: number;
  uploadedBy: Login;
  uploadedAt: string;
  description: string | null;
  sizeBytes: number;
  fileCount: number;
  current: boolean;
}

export type Action = 'NOVY_PROTOTYP' | 'NOVA_VERZE' | 'NAVRAT_VERZE' | 'SMAZANI';
export type Outcome = 'USPECH' | 'NEUSPECH';

export interface HistoryEntryItem {
  id: string;
  time: string;
  user: Login;
  prototypeId: string;
  subdomain: string;
  action: Action;
  versionNumber: number | null;
  outcome: Outcome;
  error: string | null;
}

export interface PrototypeDetail {
  id: string;
  subdomain: string;
  url: string;
  createdBy: Login;
  createdAt: string;
  currentVersionNumber: number | null;
  versions: VersionItem[];
  history: HistoryEntryItem[];
}

export interface HistoryResponse {
  entries: HistoryEntryItem[];
  summary: { total: number; failed: number };
}

export type Simulate = 'NEDOSTUPNOST' | 'CHYBA_ZAPISU' | 'CHYBA_MAZANI';

/** Names of the BPMN tasks, exactly as in docs/api.md. */
export type StepName =
  | 'Zkontrolovat archiv a subdoménu'
  | 'Uložit archiv jako novou verzi'
  | 'Nastavit vybranou verzi jako aktuální'
  | 'Smazat prototyp a uvolnit subdoménu'
  | 'Otestovat dostupnost na subdoméně'
  | 'Obnovit předchozí stav a zapsat chybu do historie'
  | 'Poslat e-mail o chybě autorovi změny'
  | 'Zapsat změnu do historie nasazení'
  | 'Odeslat notifikaci do Slacku';

export interface Step {
  name: StepName;
  status: 'OK' | 'CHYBA';
  detail: string | null;
}

export interface DeployResult {
  outcome: Outcome;
  action: Action;
  prototypeId: string;
  subdomain: string;
  url: string | null;
  versionNumber: number | null;
  currentVersionNumber: number | null;
  error: string | null;
  warnings: string[];
  steps: Step[];
}
