import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { z } from 'zod';
import { StreakFreeze, StreakFreezeSchema } from '../schemas';
import { FREEZES_ENDPOINTS } from '../endpoints';
import { queryKeys } from '@cockpit-app/shared-react-data-access';

const FreezeListSchema = z.array(StreakFreezeSchema);

/** The fields the API takes to create or replace a Streak freeze. */
export interface StreakFreezeInput {
  start_date: string;
  end_date: string;
  habit_ids: string[];
  reason: string | null;
}

/**
 * The User's Streak freezes. The key is prefixed with 'habits' so entry and
 * freeze mutations invalidating ['habits'] refresh it.
 */
export function useFreezes() {
  return useQuery<StreakFreeze[]>({
    queryKey: queryKeys.habits.freezes(),
    queryFn: () =>
      fetcher({
        url: `${environments.apiUrl}${FREEZES_ENDPOINTS.LIST}`,
        responseDataSchema: FreezeListSchema,
      }),
  });
}

/**
 * Saving or deleting a freeze changes Streaks, the report, which days accept
 * Entries and (by deleting covered Entries) the Entries themselves.
 */
function useRefreshAfterFreezeChange() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.habits.crossHabit(),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.habits.habit.all(),
    });
  };
}

export function useCreateFreeze() {
  const refresh = useRefreshAfterFreezeChange();
  return useMutation({
    mutationFn: (input: StreakFreezeInput) =>
      fetcher({
        url: `${environments.apiUrl}${FREEZES_ENDPOINTS.CREATE}`,
        responseDataSchema: StreakFreezeSchema,
        options: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      }),
    onSuccess: refresh,
  });
}

export function useUpdateFreeze() {
  const refresh = useRefreshAfterFreezeChange();
  return useMutation({
    mutationFn: ({ id, ...input }: StreakFreezeInput & { id: string }) =>
      fetcher({
        url: `${environments.apiUrl}${FREEZES_ENDPOINTS.UPDATE(id)}`,
        responseDataSchema: StreakFreezeSchema,
        options: {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      }),
    onSuccess: refresh,
  });
}

export function useDeleteFreeze() {
  const refresh = useRefreshAfterFreezeChange();
  return useMutation({
    mutationFn: (id: string) =>
      fetcher({
        url: `${environments.apiUrl}${FREEZES_ENDPOINTS.DELETE(id)}`,
        responseDataSchema: z.undefined(),
        options: { method: 'DELETE' },
      }),
    onSuccess: refresh,
  });
}
