import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import { queryKeys } from '@cockpit-app/shared-react-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { YEAR_GOALS_ENDPOINTS } from '../endpoints';
import {
  GoalDirection,
  GoalFormat,
  GoalType,
  YearGoal,
  YearGoalSchema,
} from '../schemas';

export interface GoalPayload {
  name: string;
  type?: GoalType;
  target: number;
  direction?: GoalDirection | null;
  format?: GoalFormat | null;
  unit?: string | null;
  category_id?: string | null;
  starting_amount?: number;
}

export interface MonthPayload {
  /** Null clears the amount. */
  amount: number | null;
  note: string | null;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function useYearGoals(year: number) {
  return useQuery<YearGoal[]>({
    queryKey: queryKeys.yearGoals.year(year),
    queryFn: () =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.LIST(year)}`,
        responseDataSchema: YearGoalSchema.array(),
      }),
  });
}

export function useYearGoalMutations() {
  const queryClient = useQueryClient();
  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: queryKeys.yearGoals.all(),
    });

  const createGoal = useMutation({
    mutationFn: (payload: GoalPayload & { year: number }) =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.CREATE}`,
        responseDataSchema: YearGoalSchema,
        options: {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify(payload),
        },
      }),
    onSuccess: refresh,
  });

  const updateGoal = useMutation({
    mutationFn: ({ id, ...body }: Partial<GoalPayload> & { id: string }) =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.UPDATE(id)}`,
        responseDataSchema: YearGoalSchema,
        options: {
          method: 'PATCH',
          headers: JSON_HEADERS,
          body: JSON.stringify(body),
        },
      }),
    onSuccess: refresh,
  });

  const deleteGoal = useMutation({
    mutationFn: (id: string) =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.DELETE(id)}`,
        responseDataSchema: z.undefined(),
        options: { method: 'DELETE' },
      }),
    onSuccess: refresh,
  });

  /** +1 adds one to the current month; -1 takes a wrong tap back. */
  const changeProgress = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: 1 | -1 }) =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.PROGRESS(id)}`,
        responseDataSchema: YearGoalSchema,
        options: {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ delta }),
        },
      }),
    onSuccess: refresh,
  });

  /** Replaces what a month holds: its amount (null clears it) and its note. */
  const setMonth = useMutation({
    mutationFn: ({
      id,
      month,
      ...body
    }: MonthPayload & { id: string; month: number }) =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.MONTH(id, month)}`,
        responseDataSchema: YearGoalSchema,
        options: {
          method: 'PUT',
          headers: JSON_HEADERS,
          body: JSON.stringify(body),
        },
      }),
    onSuccess: refresh,
  });

  return { createGoal, updateGoal, deleteGoal, changeProgress, setMonth };
}
