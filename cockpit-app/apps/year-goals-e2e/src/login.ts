import { expect, type Page } from '@playwright/test';

/** The admin the API's migrations seed: no secret to provide. */
const ADMIN = { email: 'admin@example.com', password: 'Admin123!' };

/** Opens the Dashboard while logged out and signs in on the real Login App. */
export async function logInOnDashboard(page: Page): Promise<void> {
  await page.goto('http://localhost:4203/');
  await page.waitForURL(/localhost:4202/);
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await page.waitForURL(/localhost:4203/);
  await expect(page.getByRole('link', { name: /^Year Goals/ })).toBeVisible();
}
