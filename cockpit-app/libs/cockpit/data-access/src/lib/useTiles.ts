import { useQuery } from '@tanstack/react-query';
import { getTiles } from './api';
import { queryKeys } from '@cockpit-app/shared-react-data-access';

export function useTiles() {
  return useQuery({ queryKey: queryKeys.dashboard.tiles(), queryFn: getTiles });
}
