import { expect, test } from '@playwright/test';
import {
  avoidMidnight,
  createHabit,
  getEntries,
  todayRow,
  uniqueHabitName,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Log a Habit on Today', () => {
  test('when the Entry save fails, the Habit is not marked done', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('log'));
    await page.reload();

    // The real stack can't fail a save on demand: only this request is faked.
    await page.route('**/api/v1/habits/*/entries', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Database unavailable' }),
          })
        : route.fallback(),
    );

    await todayRow(page, habit)
      .getByRole('button', { name: `Mark ${habit.name} done` })
      .click();

    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'unset');
    expect(await getEntries(page, habit)).toEqual([]);
  });
});
