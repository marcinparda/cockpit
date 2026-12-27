export const YEAR_GOALS_ENDPOINTS = {
  LIST: (year: number) => `/api/v1/year-goals?year=${year}`,
  CREATE: '/api/v1/year-goals',
  YEARS: '/api/v1/year-goals/years',
  COPY: '/api/v1/year-goals/copy',
  UPDATE: (id: string) => `/api/v1/year-goals/${id}`,
  DELETE: (id: string) => `/api/v1/year-goals/${id}`,
  MONTH: (id: string, month: number) =>
    `/api/v1/year-goals/${id}/months/${month}`,
  STEPS: (id: string) => `/api/v1/year-goals/${id}/steps`,
  STEP: (id: string, stepId: string) =>
    `/api/v1/year-goals/${id}/steps/${stepId}`,
  STEPS_ORDER: (id: string) => `/api/v1/year-goals/${id}/steps/order`,
  DROP: (id: string) => `/api/v1/year-goals/${id}/drop`,
  PROGRESS: (id: string) => `/api/v1/year-goals/${id}/progress`,
} as const;

export const GOAL_CATEGORIES_ENDPOINTS = {
  LIST: '/api/v1/year-goals/categories',
  CREATE: '/api/v1/year-goals/categories',
} as const;
