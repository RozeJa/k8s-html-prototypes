import { useQuery } from '@tanstack/react-query';
import { apiGet } from './client';
import type { Config, Me, PrototypeDetail, PrototypeListItem } from './types';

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
