import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import { queryKeys } from '@cockpit-app/shared-react-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { GOAL_CATEGORIES_ENDPOINTS } from '../endpoints';
import { GoalCategory, GoalCategorySchema } from '../schemas';

export function useGoalCategories() {
  return useQuery<GoalCategory[]>({
    queryKey: queryKeys.yearGoals.categories(),
    queryFn: () =>
      fetcher({
        url: `${environments.apiUrl}${GOAL_CATEGORIES_ENDPOINTS.LIST}`,
        responseDataSchema: GoalCategorySchema.array(),
      }),
  });
}

export function useCreateGoalCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      fetcher({
        url: `${environments.apiUrl}${GOAL_CATEGORIES_ENDPOINTS.CREATE}`,
        responseDataSchema: GoalCategorySchema,
        options: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        },
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: queryKeys.yearGoals.categories(),
      }),
  });
}
