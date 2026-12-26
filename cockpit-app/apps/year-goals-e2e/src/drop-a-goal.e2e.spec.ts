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

async function planGoal(yearGoals: Page, name: string, target: string) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByLabel('Name', { exact: true }).fill(name);
  await yearGoals.getByLabel('Target').fill(target);
  await yearGoals.getByRole('button', { name: 'Add goal' }).click();
  await expect(
    yearGoals.getByRole('button', { name: `Edit ${name}` }),
  ).toBeVisible();
}

async function deleteGoal(yearGoals: Page, name: string) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByRole('button', { name: `Delete ${name}` }).click();
  await yearGoals.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(yearGoals.getByText('No goals planned')).toBeVisible();
}

test.describe('Drop a goal', () => {
  test('a User drops a goal with a reason, sees it apart from the active ones and takes it back', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Films', '30');

    await yearGoals.getByRole('button', { name: 'Drop Films' }).click();
    await yearGoals.getByLabel('Reason (optional)').fill('No time');
    await yearGoals.getByRole('button', { name: 'Drop', exact: true }).click();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    const dropped = yearGoals.getByRole('region', { name: 'Dropped goals' });
    await expect(dropped.getByText('Films')).toBeVisible();
    await expect(dropped.getByText('No time')).toBeVisible();
    await expect(yearGoals.getByRole('article', { name: 'Films' })).toHaveCount(
      0,
    );

    await yearGoals.getByRole('button', { name: 'Take back Films' }).click();
    await expect(
      yearGoals.getByRole('article', { name: 'Films' }),
    ).toBeVisible();
    await expect(dropped).toHaveCount(0);

    await deleteGoal(yearGoals, 'Films');
  });

  test('cancelling the confirmation changes nothing', async ({ page }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Films', '30');

    await yearGoals.getByRole('button', { name: 'Drop Films' }).click();
    await yearGoals.getByRole('button', { name: 'Cancel' }).click();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await expect(
      yearGoals.getByRole('article', { name: 'Films' }),
    ).toBeVisible();
    await expect(
      yearGoals.getByRole('region', { name: 'Dropped goals' }),
    ).toHaveCount(0);

    await deleteGoal(yearGoals, 'Films');
  });
});
