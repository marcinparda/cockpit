import { type Page } from '@playwright/test';
import { logInAsAdmin as logIn } from '@cockpit-app/shared-e2e-login';

const LOGIN_URL = 'http://localhost:4202';
const CV_URL = 'http://localhost:4204';

/**
 * Signs in on the real Login App and lands on the CV editor. A logged-out visit to the CV App
 * goes to the public CV, not Login, so this opens Login with the CV App as its `redirect_uri`.
 */
export function logInAsAdmin(page: Page): Promise<void> {
  return logIn(page, {
    startUrl: `${LOGIN_URL}/?redirect_uri=${encodeURIComponent(`${CV_URL}/`)}`,
    landsOn: `${CV_URL}/**`,
    visible: (p) => p.getByRole('heading', { name: 'CV Editor' }),
  });
}
