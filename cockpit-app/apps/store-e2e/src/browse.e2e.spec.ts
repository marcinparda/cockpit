import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';

test.describe('Browse', () => {
  test('a logged-in user drills down from prefix to category to key and sees the entry JSON', async ({
    page,
  }) => {
    await logInAsAdmin(page);

    await page.getByRole('button', { name: 'base' }).click();
    await page.getByRole('button', { name: 'cv', exact: true }).click();
    await page.getByRole('button', { name: 'header' }).click();

    await expect(page.locator('.view-lines')).toContainText('MARCIN PARDA');
  });

  test('a logged-out user opening Store is sent to Login', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveURL(/localhost:4202/);
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});
