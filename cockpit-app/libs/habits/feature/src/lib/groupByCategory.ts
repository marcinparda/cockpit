import type { Habit } from '@cockpit-app/habits-data-access';

type Categorised = Pick<Habit, 'category_id' | 'category_name'>;

export interface CategoryGroup<T extends Categorised> {
  categoryId: string | null;
  categoryName: string;
  habits: T[];
}

const UNCATEGORIZED = 'Uncategorized';

/**
 * Groups habits by category id, keeping their order inside each group.
 * `list` keeps the order categories first appear in (Habits page, sort_order);
 * `alphabetical` sorts them by name (Today). Uncategorized is always last.
 */
export function groupByCategory<T extends Categorised>(
  habits: readonly T[],
  order: 'list' | 'alphabetical',
): CategoryGroup<T>[] {
  const groups = new Map<string | null, CategoryGroup<T>>();
  for (const habit of habits) {
    const id = habit.category_id ?? null;
    let group = groups.get(id);
    if (!group) {
      group = {
        categoryId: id,
        categoryName: habit.category_name ?? UNCATEGORIZED,
        habits: [],
      };
      groups.set(id, group);
    }
    group.habits.push(habit);
  }

  const named = [...groups.values()].filter((g) => g.categoryId !== null);
  if (order === 'alphabetical') {
    named.sort((a, b) => a.categoryName.localeCompare(b.categoryName));
  }
  const uncategorized = groups.get(null);
  return uncategorized ? [...named, uncategorized] : named;
}
