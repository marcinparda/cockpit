import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import { clearReminder, setReminder } from './settings';

test.describe('Set a daily reminder', () => {
  test.afterEach(async ({ page }) => {
    await clearReminder(page);
  });

  test('when the save fails, an error shows and the old time stays', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    await setReminder(page, '06:30');
    await page.goto('/settings');

    // The real stack can't fail a save on demand: only this request is faked.
    await page.route('**/api/v1/habits/settings', (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Database unavailable' }),
          })
        : route.fallback(),
    );

    await page.getByRole('button', { name: /^Reminder time/ }).click();
    const failed = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.status() === 500,
    );
    await page.getByRole('button', { name: 'Hour 07' }).click();
    await failed;

    await expect(page.getByRole('alert')).toContainText(
      "Couldn't save your settings",
    );
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Reminder time, 06:30' }),
    ).toBeVisible();

    // Not just the picker's local state: the stored time is unchanged.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Reminder time, 06:30' }),
    ).toBeVisible();
  });
});
