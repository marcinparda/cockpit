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
    pace: null,
    dropped: false,
    drop_reason: null,
    no_progress: false,
    not_achieved: false,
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

/** A goal made of steps: "1 of 4" on its card. A one-off goal is a list with one step. */
export function createStepsGoalMock(
  overrides: Partial<YearGoal> = {},
): YearGoal {
  const steps = overrides.steps ?? [
    { id: crypto.randomUUID(), name: 'Book a trip', done_month: null },
    { id: crypto.randomUUID(), name: 'Pack', done_month: null },
  ];
  const done = steps.filter((step) => step.done_month != null).length;
  return createGoalMock({
    name: 'Holiday',
    type: 'steps',
    target: 0,
    total: null,
    steps,
    steps_done: done,
    steps_total: steps.length,
    achieved: steps.length > 0 && done === steps.length,
    ...overrides,
  });
}
