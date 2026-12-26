import type { GoalCategory, YearGoal } from '../schemas';

export function createGoalMock(overrides: Partial<YearGoal> = {}): YearGoal {
  return {
    id: crypto.randomUUID(),
    year: 2026,
    name: '30 films',
    type: 'counter',
    target: 30,
    unit: null,
    category_id: null,
    category_name: null,
    starting_amount: 0,
    start_month: 1,
    months: [],
    total: 0,
    achieved: false,
    best_month: null,
    ...overrides,
  };
}

export function createGoalCategoryMock(
  overrides: Partial<GoalCategory> = {},
): GoalCategory {
  return { id: crypto.randomUUID(), name: 'Culture', ...overrides };
}
