import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import { clearReminder } from './settings';

test.describe('Set a daily reminder', () => {
  test.afterEach(async ({ page }) => {
    await clearReminder(page);
  });

  test('a reminder time saved in Settings is still there after a reload', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    await page.goto('/settings');

    await page.getByRole('button', { name: /^Reminder time/ }).click();
    await page.getByRole('button', { name: 'Hour 07' }).click();
    await page.getByRole('button', { name: 'Minute 45' }).click();
    await expect(
      page.getByRole('button', { name: 'Reminder time, 07:45' }),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Reminder time, 07:45' }),
    ).toBeVisible();
  });
});
