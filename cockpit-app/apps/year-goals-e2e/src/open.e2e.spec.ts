import { expect, test } from '@playwright/test';
import { logInOnDashboard } from './login';

test.describe('Open Year Goals', () => {
  test('from its Tile, a User sees the empty Year page', async ({ page }) => {
    await logInOnDashboard(page);

    const popup = page.waitForEvent('popup');
    await page.getByRole('link', { name: /^Year Goals/ }).click();
    const yearGoals = await popup;
    await yearGoals.waitForLoadState();

    await expect(yearGoals).toHaveURL(/localhost:4210/);
    await expect(
      yearGoals.getByRole('heading', { name: 'Year', exact: true }),
    ).toBeVisible();
    await expect(yearGoals.getByText('No goals yet')).toBeVisible();
    for (const name of ['Year', 'Month', 'Plan the year']) {
      await expect(yearGoals.getByRole('link', { name }).first()).toBeVisible();
    }
  });
});
