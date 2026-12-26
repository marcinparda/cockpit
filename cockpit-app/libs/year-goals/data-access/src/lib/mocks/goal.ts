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
    current_value: null,
    successful_months: null,
    missed_months: null,
    months_total: null,
    ...overrides,
  };
}

export function createGoalCategoryMock(
  overrides: Partial<GoalCategory> = {},
): GoalCategory {
  return { id: crypto.randomUUID(), name: 'Culture', ...overrides };
}

/** A monthly goal such as "12 workouts a month", with no total. */
export function createMonthlyGoalMock(
  overrides: Partial<YearGoal> = {},
): YearGoal {
  return createGoalMock({
    name: 'Workouts',
    type: 'monthly',
    target: 12,
    total: null,
    successful_months: 0,
    missed_months: 0,
    months_total: 12,
    ...overrides,
  });
}

/** An average such as "YouTube at most 1h a day" (60 minutes). */
export function createAverageGoalMock(
  overrides: Partial<YearGoal> = {},
): YearGoal {
  return createGoalMock({
    name: 'YouTube',
    type: 'average',
    target: 60,
    direction: 'at_most',
    format: 'duration',
    total: null,
    successful_months: 0,
    missed_months: 0,
    months_total: 12,
    ...overrides,
  });
}
