export const AUTHENTICATION_ENDPOINTS = {
  login: () => '/api/v1/authentication/sessions/login',
  logout: () => '/api/v1/authentication/sessions/logout',
  refresh: () => '/api/v1/authentication/tokens/refresh',
  user: () => '/api/v1/authentication/sessions/me',
  magicLinkAvailability: () =>
    '/api/v1/authentication/sessions/magic-link/availability',
  magicLinkRequest: () => '/api/v1/authentication/sessions/magic-link/request',
  magicLinkPreview: () => '/api/v1/authentication/sessions/magic-link/preview',
  magicLinkRedeem: () => '/api/v1/authentication/sessions/magic-link/redeem',
  magicLinkRedeemCode: () =>
    '/api/v1/authentication/sessions/magic-link/redeem-code',
  changePassword: () => '/api/v1/authentication/passwords/change',
} as const;
