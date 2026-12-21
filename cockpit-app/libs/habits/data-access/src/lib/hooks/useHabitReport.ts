import { useQuery } from '@tanstack/react-query';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { HabitReport, HabitReportSchema } from '../schemas';
import { REPORT_ENDPOINTS } from '../endpoints';
import { queryKeys } from '@cockpit-app/shared-react-data-access';

/** The Habit report of the Report period `from`..`to` (`YYYY-MM-DD`, inclusive). */
export function useHabitReport(from: string, to: string) {
  const params = new URLSearchParams({ from, to });
  return useQuery<HabitReport>({
    // Prefixed with 'habits' so Entry and Habit mutations invalidating ['habits'] refresh it.
    queryKey: queryKeys.habits.report(from, to),
    queryFn: () =>
      fetcher({
        url: `${environments.apiUrl}${REPORT_ENDPOINTS.REPORT}?${params.toString()}`,
        responseDataSchema: HabitReportSchema,
      }),
  });
}
