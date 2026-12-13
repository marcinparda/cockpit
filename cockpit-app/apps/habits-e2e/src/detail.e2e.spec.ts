import { expect, test } from '@playwright/test';
import {
  avoidMidnight,
  createHabit,
  getEntries,
  todayKey,
  uniqueHabitName,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Track a Habit on its detail page', () => {
  test('clicking a heatmap cell cycles a day through done, not done and unlogged', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('detail'));
    await page.goto(`/habits/${habit.id}`);
    const today = todayKey();
    const cell = (state: string) =>
      page.getByRole('gridcell', { name: `${today}: ${state}` });
    const currentStreak = page
      .getByText('Current streak')
      .locator('xpath=preceding-sibling::span');

    await expect(currentStreak).toHaveText('0');

    await cell('unlogged').click();
    await expect(cell('done')).toBeVisible();
    await expect(currentStreak).toHaveText('1');

    await cell('done').click();
    await expect(cell('not done')).toBeVisible();
    await expect(currentStreak).toHaveText('0');

    await cell('not done').click();
    await expect(cell('unlogged')).toBeVisible();
    expect(await getEntries(page, habit)).toEqual([]);
  });

  test('an unknown Habit id shows "Habit not found"', async ({ page }) => {
    await logInAsAdmin(page);

    await page.goto('/habits/00000000-0000-0000-0000-000000000000');

    // The data layer retries the 404 a few times before it gives up.
    await expect(page.getByText('Habit not found')).toBeVisible({
      timeout: 20_000,
    });
  });
});
