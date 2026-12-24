import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { UserHabitSettingsSchema, UserHabitSettings } from '../schemas';
import { SETTINGS_ENDPOINTS } from '../endpoints';
import { queryKeys } from '@cockpit-app/shared-react-data-access';

interface UpdateSettingsPayload {
  notifications_enabled?: boolean;
  push_subscription?: Record<string, unknown> | null;
  reminder_time?: string | null;
  timezone?: string | null;
}

export function useSettings() {
  return useQuery<UserHabitSettings>({
    queryKey: queryKeys.habits.settings(),
    // Every screen waits for this read to know today's date: give up fast so a failure falls back to the device's timezone.
    retry: 1,
    queryFn: () =>
      fetcher({
        url: `${environments.apiUrl}${SETTINGS_ENDPOINTS.GET}`,
        responseDataSchema: UserHabitSettingsSchema,
      }),
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSettingsPayload) =>
      fetcher({
        url: `${environments.apiUrl}${SETTINGS_ENDPOINTS.UPDATE}`,
        responseDataSchema: UserHabitSettingsSchema,
        options: {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.habits.settings(),
      });
    },
  });
}
