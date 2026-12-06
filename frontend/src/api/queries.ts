import { useQuery } from '@tanstack/react-query';
import { apiGet } from './client';
import type { Config, Me } from './types';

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
