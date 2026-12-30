/** An inclusive `YYYY-MM-DD` range, as the Habits entry queries take it. */
export interface DateRange {
  startDate: string;
  endDate: string;
}

/**
 * Every TanStack query key in the workspace (docs/standards/frontend/components.md),
 * enforced by the `@nx/workspace-query-keys-from-registry` lint rule.
 *
 * Keys are arrays and TanStack matches invalidations by prefix, so a shorter
 * builder (`habits.crossHabit()`) is the prefix its longer keys share: invalidating it
 * refreshes them all.
 */
export const queryKeys = {
  user: () => ['user'] as const,
  userPermissions: () => ['userPermissions'] as const,
  userRoles: () => ['userRoles'] as const,

  dashboard: {
    tiles: () => ['dashboard', 'tiles'] as const,
  },

  cv: {
    presetRegistry: () => ['cv-presets-registry'] as const,
    storeData: {
      all: () => ['cv-store-data'] as const,
      preset: (presetId: string) => ['cv-store-data', presetId] as const,
    },
  },

  store: {
    prefixes: () => ['store', 'prefixes'] as const,
    categories: (prefix: string) => ['store', 'categories', prefix] as const,
    keys: (prefix: string, category: string) =>
      ['store', 'keys', prefix, category] as const,
    entry: (prefix: string, category: string, key: string) =>
      ['store', 'entry', prefix, category, key] as const,
  },

  habits: {
    /**
     * The Habit list, and the prefix of every cross-habit key: Entry, Habit and
     * Freeze mutations invalidate it. Doesn't cover `habit`, `categories`,
     * `presets` or `settings`.
     */
    crossHabit: () => ['habits'] as const,
    entriesByRange: (startDate: string, endDate: string) =>
      ['habits', 'entries', startDate, endDate] as const,
    freezes: () => ['habits', 'freezes'] as const,
    report: (from: string, to: string) =>
      ['habits', 'report', from, to] as const,
    habit: {
      /** Prefix of every one-habit key. */
      all: () => ['habit'] as const,
      detail: (habitId: string) => ['habit', habitId] as const,
      entries: (habitId: string, dateRange: DateRange) =>
        ['habit', habitId, 'entries', dateRange] as const,
      streak: (habitId: string) => ['habit', habitId, 'streak'] as const,
    },
    categories: () => ['categories'] as const,
    presets: () => ['presets'] as const,
    settings: () => ['settings'] as const,
  },

  meeple: {
    narratorGames: () => ['meeple', 'narrator', 'games'] as const,
  },

  yearGoals: {
    /** Prefix of every Year Goals key: goal mutations invalidate it. */
    all: () => ['year-goals'] as const,
    year: (year: number) => ['year-goals', 'year', year] as const,
    categories: () => ['year-goals', 'categories'] as const,
    years: () => ['year-goals', 'years'] as const,
  },
} as const;
