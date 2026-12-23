/** Route globs of the API calls the mocked journeys intercept. */
export const AUTH_API_ROUTES = {
  sessions: () => '**/api/v1/authentication/sessions',
  refresh: () => '**/api/v1/authentication/tokens/refresh',
} as const;
