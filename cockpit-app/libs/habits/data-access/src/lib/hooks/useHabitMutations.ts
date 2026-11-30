import { useMutation, useQueryClient } from '@tanstack/react-query';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import { useOptimisticMutation } from '@cockpit-app/shared-react-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { HabitSchema, Habit, type HabitCategory } from '../schemas';
import { HABITS_ENDPOINTS } from '../endpoints';
import { z } from 'zod';

interface CreateHabitPayload {
  name: string;
  type: Habit['type'];
  icon?: string;
  color?: string;
  category_id?: string | null;
  frequency?: string;
  target_value?: number;
  unit?: string;
  streak_mode?: Habit['streak_mode'];
  description?: string;
}

interface UpdateHabitPayload extends Partial<CreateHabitPayload> {
  id: string;
  is_archived?: boolean;
  sort_order?: number;
}

/** The habit as the server would return it, until the create confirms. */
function pendingHabit(
  payload: CreateHabitPayload,
  id: string,
  categories: HabitCategory[] | undefined,
  sortOrder: number,
): Habit {
  return {
    icon: 'Star',
    streak_mode: 'soft',
    frequency: 'daily',
    ...payload,
    id,
    current_streak: 0,
    best_streak: 0,
    category_name:
      categories?.find((c) => c.id === payload.category_id)?.name ?? null,
    is_active: true,
    is_archived: false,
    sort_order: sortOrder,
  };
}

export function useHabitMutations() {
  const queryClient = useQueryClient();

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['habits'] });

  const createHabit = useOptimisticMutation<
    Habit,
    CreateHabitPayload,
    Habit[]
  >({
    mutationFn: (payload) =>
      fetcher({
        url: `${environments.apiUrl}${HABITS_ENDPOINTS.CREATE}`,
        responseDataSchema: HabitSchema,
        options: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      }),
    queryKeys: [['habits']],
    // Only the list: ['habits', 'entries', ...] holds entries, not habits.
    exact: true,
    updater: (old, payload, { tempId }) =>
      old && [
        ...old,
        pendingHabit(
          payload,
          tempId as string,
          queryClient.getQueryData<HabitCategory[]>(['categories']),
          old.length,
        ),
      ],
    errorMessage: 'Could not create habit',
    create: { realId: (habit) => habit.id },
  });

  const updateHabit = useMutation({
    mutationFn: ({ id, ...body }: UpdateHabitPayload) =>
      fetcher({
        url: `${environments.apiUrl}${HABITS_ENDPOINTS.UPDATE(id)}`,
        responseDataSchema: HabitSchema,
        options: {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      }),
    onSuccess: () => void invalidate(),
  });

  const deleteHabit = useMutation({
    mutationFn: (id: string) =>
      fetcher({
        url: `${environments.apiUrl}${HABITS_ENDPOINTS.DELETE(id)}`,
        responseDataSchema: z.undefined(),
        options: { method: 'DELETE' },
      }),
    onSuccess: () => void invalidate(),
  });

  const archiveHabit = useMutation({
    mutationFn: ({ id, is_archived }: { id: string; is_archived: boolean }) =>
      fetcher({
        url: `${environments.apiUrl}${HABITS_ENDPOINTS.UPDATE(id)}`,
        responseDataSchema: HabitSchema,
        options: {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_archived }),
        },
      }),
    onSuccess: () => void invalidate(),
  });

  const updateSortOrder = useMutation({
    mutationFn: ({ id, sort_order }: { id: string; sort_order: number }) =>
      fetcher({
        url: `${environments.apiUrl}${HABITS_ENDPOINTS.UPDATE(id)}`,
        responseDataSchema: HabitSchema,
        options: {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sort_order }),
        },
      }),
    onSuccess: () => void invalidate(),
  });

  return { createHabit, updateHabit, deleteHabit, archiveHabit, updateSortOrder };
}
