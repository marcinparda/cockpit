import { type Page } from '@playwright/test';
import { logInAsAdmin as logIn } from '@cockpit-app/shared-e2e-login';

/** Opens the Dashboard while logged out and signs in on the real Login App. */
export function logInOnDashboard(page: Page): Promise<void> {
  return logIn(page, {
    startUrl: 'http://localhost:4203/',
    landsOn: /localhost:4203/,
    visible: (p) => p.getByRole('link', { name: /^Year Goals/ }),
  });
}
