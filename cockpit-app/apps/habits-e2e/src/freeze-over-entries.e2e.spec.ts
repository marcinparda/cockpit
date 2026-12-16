import { expect, test } from '@playwright/test';
import {
  avoidMidnight,
  createHabit,
  deleteAllFreezes,
  getEntries,
  logDone,
  openNewFreezeWizard,
  selectOnlyHabits,
  uniqueHabitName,
  yesterdayKey,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Freeze over logged days', () => {
  test.afterEach(async ({ page }) => {
    await deleteAllFreezes(page);
  });

  async function fillWizardForYesterday(
    page: import('@playwright/test').Page,
    habit: { name: string },
  ) {
    await openNewFreezeWizard(page);
    await page.getByRole('button', { name: 'Yesterday' }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await selectOnlyHabits(page, [habit]);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
  }

  test('confirming the warning removes the Entry and the heatmap shows the day frozen', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('overwrite'));
    const yesterday = yesterdayKey();
    await logDone(page, habit, yesterday);

    await fillWizardForYesterday(page, habit);

    await expect(page.getByText('1 Entry will be removed')).toBeVisible();
    await expect(page.getByTestId('removed-entry')).toContainText(habit.name);
    await page.getByRole('button', { name: 'Remove Entries and save' }).click();
    await expect(page.getByTestId('freeze-row')).toBeVisible();

    await page.goto(`/habits/${habit.id}`);
    await expect(
      page.getByRole('gridcell', { name: `${yesterday}: frozen` }),
    ).toBeDisabled();
    expect(await getEntries(page, habit)).toEqual([]);
  });

  test('choosing Back on the warning saves nothing and keeps the Entry', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('overwrite'));
    await logDone(page, habit, yesterdayKey());

    await fillWizardForYesterday(page, habit);
    await expect(page.getByText('1 Entry will be removed')).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();

    await expect(
      page.getByRole('button', { name: 'Save', exact: true }),
    ).toBeVisible();
    expect(await getEntries(page, habit)).toHaveLength(1);
    await page.goto('/settings/freezes');
    await expect(page.getByTestId('freezes-empty')).toBeVisible();
  });
});
