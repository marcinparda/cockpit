export const DASHBOARD_ENDPOINTS = {
  tiles: () => '/api/v1/dashboard/tiles',
  favorite: (key: string) => `/api/v1/dashboard/tiles/${key}/favorite`,
} as const;
