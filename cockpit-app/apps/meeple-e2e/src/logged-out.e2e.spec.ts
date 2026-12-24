import { expect, test } from '@playwright/test';

test.describe('Open Meeple logged out', () => {
  test('without a Session, Meeple sends you to Login, and back to Meeple after logging in', async ({
    page,
  }) => {
    await page.goto('/settings');

    await page.waitForURL(/localhost:4202/);
    await expect(page.getByLabel('Email')).toBeVisible();

    // The admin the API's migrations seed: no secret to provide.
    await page.getByLabel('Email').fill('admin@example.com');
    await page.getByLabel('Password').fill('Admin123!');
    await page.getByRole('button', { name: 'Login', exact: true }).click();

    await page.waitForURL(/localhost:4209\/settings/);
    await expect(page.getByRole('switch', { name: 'Sound' })).toBeVisible();
  });
});
