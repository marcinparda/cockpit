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

async function fillGoalInNewCategory(
  yearGoals: Page,
  name: string,
  category: string,
) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByLabel('Name', { exact: true }).fill(name);
  await yearGoals.getByLabel('Target').fill('30');
  await yearGoals
    .getByLabel('Category')
    .selectOption({ label: 'New category…' });
  await yearGoals.getByLabel('New category name').fill(category);
}

async function deleteGoal(yearGoals: Page, name: string) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByRole('button', { name: `Delete ${name}` }).click();
  await yearGoals.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(yearGoals.getByText('No goals planned')).toBeVisible();
}

test.describe('Plan a goal in a new category', () => {
  test('a User adds a goal with a new category and sees it listed under it', async ({
    page,
  }) => {
    const category = `Culture ${Date.now()}`;
    const yearGoals = await openYearGoals(page);

    await fillGoalInNewCategory(yearGoals, '30 films', category);
    await yearGoals.getByRole('button', { name: 'Add goal' }).click();
    await expect(
      yearGoals.getByRole('button', { name: 'Edit 30 films' }),
    ).toBeVisible();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await expect(
      yearGoals
        .getByRole('region', { name: category })
        .getByRole('article', { name: '30 films' }),
    ).toBeVisible();

    await deleteGoal(yearGoals, '30 films');
  });

  test('when the goal save fails once the User saves again and sees one category', async ({
    page,
  }) => {
    const category = `Culture ${Date.now()}`;
    const yearGoals = await openYearGoals(page);

    // Only the first goal save is faked to fail: the category is created for real.
    let failed = false;
    await yearGoals.route('**/api/v1/year-goals', (route) => {
      if (route.request().method() === 'POST' && !failed) {
        failed = true;
        return route.abort();
      }
      return route.continue();
    });
    await fillGoalInNewCategory(yearGoals, '30 films', category);
    await yearGoals.getByRole('button', { name: 'Add goal' }).click();
    await expect(yearGoals.getByRole('alert')).toContainText(
      'could not be saved',
    );

    await yearGoals.getByRole('button', { name: 'Add goal' }).click();
    await expect(
      yearGoals.getByRole('button', { name: 'Edit 30 films' }),
    ).toBeVisible();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await expect(yearGoals.getByRole('region', { name: category })).toHaveCount(
      1,
    );

    await yearGoals.unroute('**/api/v1/year-goals');
    await deleteGoal(yearGoals, '30 films');
  });
});
