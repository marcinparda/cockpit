import { expect, type Locator, type Page } from '@playwright/test';

/** The admin the API's migrations seed: no secret to provide. */
export const ADMIN = { email: 'admin@example.com', password: 'Admin123!' };

const LOGIN_URL = /localhost:4202/;

interface LogInOptions {
  /**
   * Where the test starts. An App's address when a logged-out visit goes to Login, or Login's own
   * address with a `redirect_uri` when it doesn't (the CV App shows the public CV).
   */
  startUrl: string;
  /** The address the User lands on after signing in. */
  landsOn: string | RegExp;
  /** What must show on the page they land on. */
  visible?: (page: Page) => Locator;
}

/** Opens `startUrl`, signs in on the real Login App as the seeded admin and waits for the landing page. */
export async function logInAsAdmin(
  page: Page,
  { startUrl, landsOn, visible }: LogInOptions,
): Promise<void> {
  await page.goto(startUrl);
  await page.waitForURL(LOGIN_URL);
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await page.waitForURL(landsOn);
  if (visible) await expect(visible(page)).toBeVisible();
}
