import { expect, type Page } from '@playwright/test';

/** The admin the API's migrations seed: no secret to provide. */
const ADMIN = { email: 'admin@example.com', password: 'Admin123!' };

/** Opens Habits while logged out, signs in on the real Login App and lands back on Today. */
export async function logInAsAdmin(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForURL(/localhost:4202/);
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await page.waitForURL(/localhost:4208/);
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
}
