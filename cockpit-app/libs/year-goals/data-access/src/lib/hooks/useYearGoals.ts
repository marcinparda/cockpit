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
  /** Not needed by a goal made of steps. */
  target?: number;
  /** The names of a goal made of steps, in order. */
  steps?: string[];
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

export interface StepPayload {
  name?: string;
  done?: boolean;
  done_month?: number;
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

/** The years in which the User has goals, latest first. */
export function useGoalYears() {
  return useQuery<number[]>({
    queryKey: queryKeys.yearGoals.years(),
    queryFn: () =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.YEARS}`,
        responseDataSchema: z.number().int().array(),
      }),
  });
}

export interface CopyPayload {
  from_year: number;
  to_year: number;
  /** Each chosen goal, with the target it gets in the new year. */
  goals: { goal_id: string; target?: number }[];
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

  /** Copies chosen goals of an earlier year, without results, notes, ticks or the Starting amount. */
  const copyGoals = useMutation({
    mutationFn: (payload: CopyPayload) =>
      fetcher({
        url: `${environments.apiUrl}${YEAR_GOALS_ENDPOINTS.COPY}`,
        responseDataSchema: YearGoalSchema.array(),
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

  const sendStep = (
    method: string,
    url: string,
    body?: Record<string, unknown>,
  ) =>
    fetcher({
      url: `${environments.apiUrl}${url}`,
      responseDataSchema: YearGoalSchema,
      options: {
        method,
        headers: JSON_HEADERS,
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    });

  /** Drops a goal, with an optional reason. Its history stays. */
  const dropGoal = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      sendStep('POST', YEAR_GOALS_ENDPOINTS.DROP(id), {
        reason: reason?.trim() || null,
      }),
    onSuccess: refresh,
  });

  const takeBackGoal = useMutation({
    mutationFn: (id: string) =>
      sendStep('DELETE', YEAR_GOALS_ENDPOINTS.DROP(id)),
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

  const addStep = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      sendStep('POST', YEAR_GOALS_ENDPOINTS.STEPS(id), { name }),
    onSuccess: refresh,
  });

  /** Renames a step, ticks it off (`done`, in the current month unless `done_month` is given), unticks it or corrects its month. */
  const changeStep = useMutation({
    mutationFn: ({
      id,
      stepId,
      ...body
    }: StepPayload & { id: string; stepId: string }) =>
      sendStep('PATCH', YEAR_GOALS_ENDPOINTS.STEP(id, stepId), { ...body }),
    onSuccess: refresh,
  });

  const removeStep = useMutation({
    mutationFn: ({ id, stepId }: { id: string; stepId: string }) =>
      sendStep('DELETE', YEAR_GOALS_ENDPOINTS.STEP(id, stepId)),
    onSuccess: refresh,
  });

  /** Puts the steps in a new order: lists every step id once. */
  const reorderSteps = useMutation({
    mutationFn: ({ id, stepIds }: { id: string; stepIds: string[] }) =>
      sendStep('PUT', YEAR_GOALS_ENDPOINTS.STEPS_ORDER(id), {
        step_ids: stepIds,
      }),
    onSuccess: refresh,
  });

  return {
    createGoal,
    copyGoals,
    updateGoal,
    deleteGoal,
    dropGoal,
    takeBackGoal,
    changeProgress,
    setMonth,
    addStep,
    changeStep,
    removeStep,
    reorderSteps,
  };
}
