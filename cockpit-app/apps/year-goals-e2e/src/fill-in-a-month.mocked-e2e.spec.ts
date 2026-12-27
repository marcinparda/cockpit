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
}

test.describe('Fill in a month with the network down', () => {
  // Only the saving request is faked to fail: the rest runs against the real stack.
  test('when saving fails the User sees it was not saved and the typed values stay', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Films', '30');
    await yearGoals
      .getByRole('link', { name: 'Month', exact: true })
      .first()
      .click();

    await yearGoals.route('**/api/v1/year-goals/*/months/*', (route) =>
      route.abort(),
    );
    await yearGoals.getByLabel('Amount Films').fill('3');
    await yearGoals.getByLabel('Note Films').fill('Offline');
    await yearGoals.getByRole('button', { name: /^Save / }).click();

    await expect(yearGoals.getByRole('alert')).toContainText('Not saved');
    await expect(yearGoals.getByLabel('Amount Films')).toHaveValue('3');
    await expect(yearGoals.getByLabel('Note Films')).toHaveValue('Offline');

    await yearGoals.unroute('**/api/v1/year-goals/*/months/*');
    await deleteGoal(yearGoals, 'Films');
  });
});
