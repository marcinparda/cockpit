import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

/** Signs in on the Dashboard and opens Year Goals from its Tile. */
async function openYearGoals(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Year Goals/ }).click();
  const yearGoals = await popup;
  await yearGoals.waitForLoadState();
  return yearGoals;
}

async function openPlan(yearGoals: Page): Promise<void> {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
}

test.describe('Tick off steps', () => {
  test('a User adds two steps, ticks both off and sees the goal achieved', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);

    await openPlan(yearGoals);
    await yearGoals.getByLabel('Name', { exact: true }).fill('Holiday');
    await yearGoals.getByLabel('Type').selectOption('steps');
    await yearGoals
      .getByLabel('Steps (one per line)')
      .fill('Book a trip\nPack');
    await yearGoals.getByRole('button', { name: 'Add goal' }).click();
    await expect(
      yearGoals.getByRole('button', { name: 'Edit Holiday' }),
    ).toBeVisible();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await expect(yearGoals.getByText('0 of 2', { exact: true })).toBeVisible();
    await yearGoals.getByRole('link', { name: 'Holiday' }).click();
    await yearGoals
      .getByRole('checkbox', { name: 'Done: Book a trip' })
      .click();
    await expect(yearGoals.getByText('1 of 2 steps done')).toBeVisible();
    await yearGoals.getByRole('checkbox', { name: 'Done: Pack' }).click();
    await expect(
      yearGoals.getByText(/2 of 2 steps done.*Achieved/),
    ).toBeVisible();
    await expect(yearGoals.getByText(/^Done in /)).toHaveCount(2);

    // Leave no goal behind: the other journeys share this User's data.
    await openPlan(yearGoals);
    await yearGoals.getByRole('button', { name: 'Delete Holiday' }).click();
    await yearGoals
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(yearGoals.getByText('No goals planned')).toBeVisible();
  });

  test('a list saved without any step says what is missing', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);

    await openPlan(yearGoals);
    await yearGoals.getByLabel('Name', { exact: true }).fill('Holiday');
    await yearGoals.getByLabel('Type').selectOption('steps');
    await yearGoals.getByRole('button', { name: 'Add goal' }).click();

    await expect(yearGoals.getByText('Add at least one step')).toBeVisible();
    await expect(yearGoals.getByText('No goals planned')).toBeVisible();
  });
});
