import { expect, test } from '@playwright/test';
import { createHabit, listHabits, uniqueHabitName } from './habits';
import { logInAsAdmin } from './login';

test.describe('Archive a Habit', () => {
  test('when the archive save fails, the Habit stays where it was', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('archive'));
    await page.goto('/habits');

    // The real stack can't fail an update on demand: only this request is faked.
    await page.route('**/api/v1/habits/*', (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Database unavailable' }),
          })
        : route.fallback(),
    );

    const viewStats = page.getByRole('button', {
      name: `View stats for ${habit.name}`,
    });
    await viewStats
      .locator('xpath=..')
      .getByRole('button', { name: 'Actions' })
      .click();
    const failed = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.status() === 500,
    );
    await page.getByRole('menuitem', { name: 'Archive' }).click();
    await failed;

    await expect(viewStats).toBeVisible();
    const stored = (await listHabits(page)).find((h) => h.id === habit.id);
    expect(stored?.is_archived).toBe(false);
  });
});
