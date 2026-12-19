import { expect, test } from '@playwright/test';
import {
  API_URL,
  avoidMidnight,
  createHabit,
  deleteAllFreezes,
  doneButton,
  todayKey,
  uniqueHabitName,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Edit and delete a Streak freeze', () => {
  test.afterEach(async ({ page }) => {
    await deleteAllFreezes(page);
  });

  test('removing a Habit frees it, and deleting the freeze frees the rest', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const a = await createHabit(page, uniqueHabitName('edit'));
    const b = await createHabit(page, uniqueHabitName('edit'));
    const created = await page.request.post(`${API_URL}/freezes`, {
      data: {
        start_date: todayKey(),
        end_date: todayKey(),
        habit_ids: [a.id, b.id],
        reason: 'Trip',
      },
    });
    expect(created.ok()).toBe(true);

    await page.goto('/settings/freezes');
    await page
      .getByTestId('freeze-row')
      .filter({ hasText: 'Trip' })
      .getByRole('link')
      .click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel(b.name).uncheck();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('freeze-row')).toBeVisible();

    await page.goto('/');
    await expect(doneButton(page, b)).toBeEnabled();
    await expect(doneButton(page, a)).toBeDisabled();

    await page.goto('/settings/freezes');
    await page.getByTestId('freeze-row').getByRole('link').click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Delete freeze' }).click();
    await expect(page.getByTestId('freezes-empty')).toBeVisible();

    await page.goto('/');
    await expect(doneButton(page, a)).toBeEnabled();
    await expect(doneButton(page, b)).toBeEnabled();
  });
});
