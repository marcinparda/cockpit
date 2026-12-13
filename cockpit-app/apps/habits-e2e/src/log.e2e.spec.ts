import { expect, test } from '@playwright/test';
import {
  avoidMidnight,
  createHabit,
  dayCount,
  getEntries,
  todayRow,
  uniqueHabitName,
  yesterdayKey,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Log a Habit on Today', () => {
  test('✓ marks a yes/no Habit done, raises x/y and survives a reload', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('log'));
    await page.reload();
    const before = await dayCount(page);

    await todayRow(page, habit)
      .getByRole('button', { name: `Mark ${habit.name} done` })
      .click();

    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'done');
    await expect(
      page.getByText(`${before.done + 1}/${before.total}`),
    ).toBeVisible();

    await page.reload();
    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'done');
    await expect(
      page.getByText(`${before.done + 1}/${before.total}`),
    ).toBeVisible();
  });

  test('tapping the active ✓ again clears the log', async ({ page }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('log'));
    await page.reload();
    const before = await dayCount(page);
    const done = todayRow(page, habit).getByRole('button', {
      name: `Mark ${habit.name} done`,
    });

    await done.click();
    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'done');
    await done.click();

    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'unset');
    await expect(
      page.getByText(`${before.done}/${before.total}`),
    ).toBeVisible();
    expect(await getEntries(page, habit)).toEqual([]);
  });

  test('✓ on a numeric Habit opens the Habit sheet and saves the value', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('log'), 'numeric');
    await page.reload();

    await todayRow(page, habit)
      .getByRole('button', { name: `Mark ${habit.name} done` })
      .click();
    await page.getByLabel('Value').fill('7');
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();

    await expect(todayRow(page, habit)).toContainText('7');
    const entries = await getEntries(page, habit);
    expect(entries.map((e) => e.numeric_value)).toEqual([7]);
  });

  test('a past day picked in the day strip gets the log instead of today', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('log'));
    await page.reload();

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(page.getByRole('button', { name: 'Today' })).toBeVisible();
    await todayRow(page, habit)
      .getByRole('button', { name: `Mark ${habit.name} done` })
      .click();

    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'done');
    await expect
      .poll(async () => (await getEntries(page, habit)).map((e) => e.logged_at))
      .toEqual([yesterdayKey()]);
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await expect(todayRow(page, habit)).toHaveAttribute('data-value', 'unset');
  });
});
