import { expect, type Page } from '@playwright/test';

/** The admin the API's migrations seed: no secret to provide. */
const ADMIN = { email: 'admin@example.com', password: 'Admin123!' };

const LOGIN_URL = 'http://localhost:4202';
const CV_URL = 'http://localhost:4204';

/**
 * Signs in on the real Login App and lands on the CV editor. A logged-out visit to the CV App
 * goes to the public CV, not Login, so this opens Login with the CV App as its `redirect_uri`.
 */
export async function logInAsAdmin(page: Page): Promise<void> {
  await page.goto(
    `${LOGIN_URL}/?redirect_uri=${encodeURIComponent(`${CV_URL}/`)}`,
  );
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await page.waitForURL(/localhost:4204/);
  await expect(page.getByRole('heading', { name: 'CV Editor' })).toBeVisible();
}
