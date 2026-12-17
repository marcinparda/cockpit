import { expect, test } from '@playwright/test';
import {
  avoidMidnight,
  createHabit,
  deleteAllFreezes,
  doneButton,
  openNewFreezeWizard,
  selectOnlyHabits,
  todayRow,
  uniqueHabitName,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Create a Streak freeze', () => {
  test.afterEach(async ({ page }) => {
    await deleteAllFreezes(page);
  });

  test('a freeze over today is listed as active and freezes its Habits on Today', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const frozen1 = await createHabit(page, uniqueHabitName('freeze'));
    const frozen2 = await createHabit(page, uniqueHabitName('freeze'));
    const loose = await createHabit(page, uniqueHabitName('freeze'));
    await openNewFreezeWizard(page);

    await page.getByRole('button', { name: 'Next 7 days' }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await selectOnlyHabits(page, [frozen1, frozen2]);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel(/Reason/).fill('Holiday');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    const row = page.getByTestId('freeze-row').filter({ hasText: 'Holiday' });
    await expect(row).toContainText('active');
    await expect(row).toContainText(frozen1.name);

    await page.goto('/');
    for (const habit of [frozen1, frozen2]) {
      await expect(todayRow(page, habit)).toContainText('Frozen until');
      await expect(todayRow(page, habit)).toContainText('Holiday');
      await expect(doneButton(page, habit)).toBeDisabled();
    }
    await expect(doneButton(page, loose)).toBeEnabled();
  });

  test('the wizard blocks an end before the start and a freeze with no Habit', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    await createHabit(page, uniqueHabitName('freeze'));
    await openNewFreezeWizard(page);

    await page.getByLabel('To', { exact: true }).fill('2000-01-01');
    await expect(page.getByRole('alert')).toHaveText(
      "The end can't be before the start.",
    );
    await expect(
      page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeDisabled();

    await page.getByRole('button', { name: 'Today only' }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'None' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Pick at least one Habit.',
    );
    await expect(
      page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeDisabled();
  });
});
