import { type Page } from '@playwright/test';
import { logInAsAdmin as logIn } from '@cockpit-app/shared-e2e-login';

/** Opens Habits while logged out, signs in on the real Login App and lands back on Today. */
export function logInAsAdmin(page: Page): Promise<void> {
  return logIn(page, {
    startUrl: '/',
    landsOn: /localhost:4208/,
    visible: (p) => p.getByRole('heading', { name: 'Today' }),
  });
}
