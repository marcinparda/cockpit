export const HABITS_ENDPOINTS = {
  LIST: '/api/v1/habits',
  /** The list endpoint hides archived Habits unless asked for all. */
  LIST_ALL: '/api/v1/habits?archived=all',
  DETAIL: (id: string) => `/api/v1/habits/${id}`,
  CREATE: '/api/v1/habits',
  UPDATE: (id: string) => `/api/v1/habits/${id}`,
  DELETE: (id: string) => `/api/v1/habits/${id}`,
} as const;

export const CATEGORIES_ENDPOINTS = {
  LIST: '/api/v1/habits/categories',
  DETAIL: (id: string) => `/api/v1/habits/categories/${id}`,
  CREATE: '/api/v1/habits/categories',
  UPDATE: (id: string) => `/api/v1/habits/categories/${id}`,
  DELETE: (id: string) => `/api/v1/habits/categories/${id}`,
} as const;

export const ENTRIES_ENDPOINTS = {
  ALL_BY_RANGE: '/api/v1/habits/entries',
  BY_HABIT: (habitId: string) => `/api/v1/habits/${habitId}/entries`,
  UPSERT: (habitId: string) => `/api/v1/habits/${habitId}/entries`,
  DELETE_ENTRY: (habitId: string, entryId: string) =>
    `/api/v1/habits/${habitId}/entries/${entryId}`,
} as const;

export const FREEZES_ENDPOINTS = {
  LIST: '/api/v1/habits/freezes',
  CREATE: '/api/v1/habits/freezes',
  UPDATE: (id: string) => `/api/v1/habits/freezes/${id}`,
  DELETE: (id: string) => `/api/v1/habits/freezes/${id}`,
} as const;

export const STREAK_ENDPOINTS = {
  STREAK: (habitId: string) => `/api/v1/habits/${habitId}/streak`,
} as const;

export const REPORT_ENDPOINTS = {
  REPORT: '/api/v1/habits/report',
} as const;

export const SETTINGS_ENDPOINTS = {
  GET: '/api/v1/habits/settings',
  UPDATE: '/api/v1/habits/settings',
  VAPID_PUBLIC_KEY: '/api/v1/habits/settings/vapid-public-key',
} as const;

export const PRESETS_ENDPOINTS = {
  LIST: '/api/v1/presets',
} as const;
