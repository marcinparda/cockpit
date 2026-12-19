import { expect, test } from '@playwright/test';
import {
  API_URL,
  avoidMidnight,
  createHabit,
  deleteAllFreezes,
  listFreezes,
  todayKey,
  uniqueHabitName,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Edit a Streak freeze when the API rejects the save', () => {
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await deleteAllFreezes(page);
  });

  test('the wizard shows the error and the freeze is unchanged', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('reject'));
    const created = await page.request.post(`${API_URL}/freezes`, {
      data: {
        start_date: todayKey(),
        end_date: todayKey(),
        habit_ids: [habit.id],
        reason: 'Keep',
      },
    });
    expect(created.ok()).toBe(true);
    // Only the save is faked: the API cannot be made to reject a valid freeze.
    await page.route(`${API_URL}/freezes/*`, async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Server exploded' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/settings/freezes');
    await page
      .getByTestId('freeze-row')
      .filter({ hasText: 'Keep' })
      .getByRole('link')
      .click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel(/Reason/).fill('Changed');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('alert')).toContainText(
      "Couldn't save the freeze",
    );
    expect((await listFreezes(page))[0].reason).toBe('Keep');
  });
});
