import { expect, test } from '@playwright/test';
import {
  API_URL,
  avoidMidnight,
  createHabit,
  todayKey,
  uniqueHabitName,
} from './habits';
import { logInAsAdmin } from './login';

test.describe('Read the Habit report', () => {
  test('opens from /stats, follows the chosen range and copies as Markdown', async ({
    page,
    context,
  }) => {
    await avoidMidnight();
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await logInAsAdmin(page);
    const habit = await createHabit(page, uniqueHabitName('report'));
    const logged = await page.request.post(`${API_URL}/${habit.id}/entries`, {
      data: { logged_at: todayKey(), boolean_value: true },
    });
    expect(logged.ok()).toBe(true);

    await page.goto('/stats');
    await expect(page).toHaveURL(/\/report/);
    const row = page.getByTestId('report-row').filter({ hasText: habit.name });
    await expect(row).toContainText('1/1');

    // A range that ends before the Habit existed lists no row for it.
    const today = todayKey();
    await page.getByLabel('From', { exact: true }).fill('2000-01-01');
    await page.getByLabel('To', { exact: true }).fill('2000-01-31');
    await expect(page).toHaveURL(/from=2000-01-01&to=2000-01-31/);
    await expect(row).toHaveCount(0);

    await page.getByLabel('To', { exact: true }).fill(today);
    await expect(row).toContainText('1/1');

    await page.getByRole('button', { name: 'Copy as Markdown' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    const markdown = await page.evaluate(() => navigator.clipboard.readText());
    expect(markdown).toContain('### Habits ·');
    expect(markdown).toContain(`- ${habit.name}: 1/1`);
  });
});
