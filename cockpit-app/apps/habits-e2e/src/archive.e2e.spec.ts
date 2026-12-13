import { expect, test } from '@playwright/test';
import { createHabit, todayRow, uniqueHabitName } from './habits';
import { logInAsAdmin } from './login';

test.describe('Archive a Habit', () => {
  test('an archived Habit leaves Today and the Habits list and shows under "show archived"', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('archive'));
    await page.goto('/');
    await expect(todayRow(page, habit)).toBeVisible();

    await page.goto('/habits');
    const row = page
      .getByRole('button', { name: `View stats for ${habit.name}` })
      .locator('xpath=..');
    await row.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Archive' }).click();

    await expect(
      page.getByRole('button', { name: `View stats for ${habit.name}` }),
    ).toHaveCount(0);
    await page.getByLabel('Show archived').check();
    await expect(
      page.getByRole('button', { name: `View stats for ${habit.name}` }),
    ).toBeVisible();

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    await expect(todayRow(page, habit)).toHaveCount(0);
  });
});
