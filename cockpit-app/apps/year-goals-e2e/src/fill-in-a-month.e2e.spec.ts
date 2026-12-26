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

test.describe('Fill in a month', () => {
  test('a User types amounts for two goals and a note, and sees the totals on the Year page', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Films', '30');
    await planGoal(yearGoals, 'Books', '12');

    await yearGoals
      .getByRole('link', { name: 'Month', exact: true })
      .first()
      .click();
    await yearGoals.getByLabel('Amount Films').fill('3');
    await yearGoals.getByLabel('Amount Books').fill('2');
    await yearGoals.getByLabel('Note Books').fill('Slow month');
    await yearGoals.getByRole('button', { name: /^Save / }).click();
    await expect(yearGoals.getByText('Not saved')).toHaveCount(0);

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await expect(yearGoals.getByRole('img', { name: '3 of 30' })).toBeVisible();
    await expect(yearGoals.getByRole('img', { name: '2 of 12' })).toBeVisible();

    await deleteGoal(yearGoals, 'Films');
    await deleteGoal(yearGoals, 'Books');
  });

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

test.describe('Correct a past month', () => {
  test('a User raises an earlier month, the total grows, and a future month cannot be opened', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planGoal(yearGoals, 'Films', '30');
    await yearGoals
      .getByRole('link', { name: 'Month', exact: true })
      .first()
      .click();

    // Never a future month.
    await expect(
      yearGoals.getByRole('button', { name: 'Next month' }),
    ).toBeDisabled();

    // The current month may be January: only step back when an earlier month exists.
    const previous = yearGoals.getByRole('button', { name: 'Previous month' });
    test.skip(await previous.isDisabled(), 'January has no earlier month');
    await previous.click();
    await yearGoals.getByLabel('Amount Films').fill('5');
    await yearGoals.getByRole('button', { name: /^Save / }).click();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await expect(yearGoals.getByRole('img', { name: '5 of 30' })).toBeVisible();

    await deleteGoal(yearGoals, 'Films');
  });
});
