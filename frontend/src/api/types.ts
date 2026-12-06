// Typy kontraktu z docs/api.md. Měnit jen spolu s kontraktem.

export type Login = string;

export interface Me {
  login: Login;
  name: string;
  email: string;
}

export interface LogoutResponse {
  logoutUrl: string | null;
}

export interface Config {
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

export interface Version {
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

export interface HistoryEntry {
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
  /** Seřazené od nejvyššího čísla. */
  versions: Version[];
  /** Seřazené od nejnovějšího. */
  history: HistoryEntry[];
}

export type CheckRule = 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'S1' | 'S2' | 'S3';

export interface CheckError {
  rule: CheckRule;
  file: string | null;
  message: string;
}

export interface CheckFailedResponse {
  /** Nad limitem backendu končí souhrnnou položkou „… a dalších N chyb.“ */
  errors: CheckError[];
  /** Skutečný počet chyb, souhrnná položka se nepočítá. */
  total: number;
}

export interface MessageResponse {
  message: string;
}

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
  /** null u smazání */
  url: string | null;
  versionNumber: number | null;
  currentVersionNumber: number | null;
  error: string | null;
  warnings: string[];
  steps: Step[];
}

export type Simulate = 'NEDOSTUPNOST' | 'CHYBA_ZAPISU' | 'CHYBA_MAZANI';

export interface SetCurrentVersionRequest {
  versionNumber: number;
  simulate?: Simulate;
}

export interface DeleteRequest {
  simulate?: Simulate;
}

export interface HistoryQuery {
  subdomain?: string;
  from?: string;
  to?: string;
}

export interface HistoryResponse {
  entries: HistoryEntry[];
  summary: { total: number; failed: number };
}
