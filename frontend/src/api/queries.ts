import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiGet } from './client';
import type {
  Config,
  HistoryQuery,
  HistoryResponse,
  Me,
  PrototypeDetail,
  PrototypeListItem,
} from './types';

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => apiGet<Me>('/api/me'), staleTime: Infinity });
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: () => apiGet<Config>('/api/config'),
    staleTime: Infinity,
  });
}

export function usePrototypes() {
  return useQuery({
    queryKey: ['prototypes'],
    queryFn: () => apiGet<PrototypeListItem[]>('/api/prototypes'),
  });
}

/** Klíč pod `['prototypes']`, aby změna prototypu obnovila seznam i detail najednou. */
export function usePrototype(id: string) {
  return useQuery({
    queryKey: ['prototypes', id],
    queryFn: () => apiGet<PrototypeDetail>(`/api/prototypes/${encodeURIComponent(id)}`),
  });
}

/** Bez `enabled` se neptá, např. při neplatném období. */
export function useHistory(query: HistoryQuery, enabled = true) {
  return useQuery({
    queryKey: ['history', query],
    queryFn: () => {
      // URLSearchParams, protože `+` v posunu časové zóny by jinak backend přečetl jako mezeru.
      const params = new URLSearchParams();
      for (const [name, value] of Object.entries(query)) if (value) params.set(name, value);
      return apiGet<HistoryResponse>(`/api/history?${params}`);
    },
    enabled,
    // Při změně filtru zůstanou vidět předchozí záznamy, tabulka neproblikne.
    placeholderData: keepPreviousData,
  });
}

export function useHistorySubdomains() {
  return useQuery({
    queryKey: ['history-subdomains'],
    queryFn: () => apiGet<string[]>('/api/history/subdomains'),
  });
}
