import type { StreakFreeze } from '../schemas';

export function createFreezeMock(
  overrides: Partial<StreakFreeze> = {},
): StreakFreeze {
  return {
    id: crypto.randomUUID(),
    start_date: '2026-01-10',
    end_date: '2026-01-12',
    habit_ids: [],
    reason: null,
    ...overrides,
  };
}
