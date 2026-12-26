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

test.describe("Look at a goal's history", () => {
  test('a User opens a goal with a month and sees the chart and the best month', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Films', '30');
    await yearGoals
      .getByRole('link', { name: 'Month', exact: true })
      .first()
      .click();
    await yearGoals.getByLabel('Amount Films').fill('3');
    await yearGoals.getByLabel('Note Films').fill('Good month');
    await yearGoals.getByRole('button', { name: /^Save / }).click();
    await expect(yearGoals.getByText('Not saved')).toHaveCount(0);

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await yearGoals.getByRole('link', { name: 'Films' }).click();

    await expect(
      yearGoals.getByRole('heading', { name: 'Films' }),
    ).toBeVisible();
    await expect(yearGoals.getByText(/^Best month: .* with 3$/)).toBeVisible();
    await expect(
      yearGoals.getByRole('img', { name: 'Chart of Films by month' }),
    ).toBeVisible();
    await expect(yearGoals.getByText('Good month')).toBeVisible();

    await deleteGoal(yearGoals, 'Films');
  });

  test('a User opens a goal without records and sees an empty state, not an empty chart', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Books', '12');
    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await yearGoals.getByRole('link', { name: 'Books' }).click();

    await expect(yearGoals.getByText('No months recorded yet')).toBeVisible();
    await expect(
      yearGoals.getByRole('img', { name: 'Chart of Books by month' }),
    ).toHaveCount(0);

    await deleteGoal(yearGoals, 'Books');
  });
});
