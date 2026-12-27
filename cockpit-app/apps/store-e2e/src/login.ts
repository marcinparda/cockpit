import { type Page } from '@playwright/test';
import { logInAsAdmin as logIn } from '@cockpit-app/shared-e2e-login';

/** Opens Store while logged out, signs in on the real Login App and lands back on Store. */
export function logInAsAdmin(page: Page): Promise<void> {
  return logIn(page, {
    startUrl: '/',
    landsOn: /localhost:4205/,
    visible: (p) => p.getByRole('button', { name: 'base' }),
  });
}
