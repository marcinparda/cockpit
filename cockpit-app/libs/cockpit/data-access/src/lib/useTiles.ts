import { useQuery } from '@tanstack/react-query';
import { getTiles } from './api';

export const tilesQueryKey = ['dashboard', 'tiles'] as const;

export function useTiles() {
  return useQuery({ queryKey: tilesQueryKey, queryFn: getTiles });
}
