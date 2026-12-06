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
