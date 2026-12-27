import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

const THIS_YEAR = new Date().getFullYear();
const NEXT_YEAR = THIS_YEAR + 1;

/** Signs in on the Dashboard and opens Year Goals from its Tile. */
async function openYearGoals(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Year Goals/ }).click();
  const yearGoals = await popup;
  await yearGoals.waitForLoadState();
  return yearGoals;
}

async function openPlan(yearGoals: Page, year: number) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByRole('button', { name: String(year) }).click();
}

async function planGoal(yearGoals: Page, name: string, target: string) {
  await yearGoals.getByLabel('Name', { exact: true }).fill(name);
  await yearGoals.getByLabel('Target').fill(target);
  await yearGoals.getByRole('button', { name: 'Add goal' }).click();
  await expect(
    yearGoals.getByRole('button', { name: `Edit ${name}` }),
  ).toBeVisible();
}

async function deleteGoals(yearGoals: Page, year: number, names: string[]) {
  await openPlan(yearGoals, year);
  for (const name of names) {
    await yearGoals.getByRole('button', { name: `Delete ${name}` }).click();
    await yearGoals
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(
      yearGoals.getByRole('button', { name: `Delete ${name}` }),
    ).toHaveCount(0);
  }
}

test.describe('Plan a year from an earlier one', () => {
  test('a User copies two of three goals, raises one target and sees both without results', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await openPlan(yearGoals, THIS_YEAR);
    await planGoal(yearGoals, 'Films', '30');
    await planGoal(yearGoals, 'Books', '12');
    await planGoal(yearGoals, 'Runs', '50');

    await openPlan(yearGoals, NEXT_YEAR);
    const copy = yearGoals.getByRole('region', { name: 'Copy goals' });
    await expect(copy.getByLabel('Copy from')).toHaveValue(String(THIS_YEAR));
    await expect(copy.getByRole('checkbox', { name: /Books/ })).toBeChecked();
    await copy.getByRole('checkbox', { name: /Books/ }).uncheck();
    await copy.getByLabel('Target of Films', { exact: true }).fill('40');
    await copy.getByRole('button', { name: /^Copy 2 goals/ }).click();
    await expect(
      copy.getByText(`Copied 2 goals into ${NEXT_YEAR}.`),
    ).toBeVisible();

    const planned = yearGoals.getByRole('region', {
      name: 'Goals of the year',
    });
    await expect(planned.getByText('Films')).toBeVisible();
    await expect(planned.getByText('Runs')).toBeVisible();
    await expect(planned.getByText('Books')).toHaveCount(0);
    await expect(planned.getByText(/^40/)).toBeVisible();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await yearGoals.locator('#year-switcher').selectOption(String(NEXT_YEAR));
    await expect(
      yearGoals.getByRole('article', { name: 'Films' }),
    ).toContainText('0');
    await expect(
      yearGoals.getByRole('article', { name: 'Runs' }),
    ).toBeVisible();

    await deleteGoals(yearGoals, NEXT_YEAR, ['Films', 'Runs']);
    await deleteGoals(yearGoals, THIS_YEAR, ['Films', 'Books', 'Runs']);
  });

  test('a User without earlier years sees no copy option and is led to adding a goal', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await openPlan(yearGoals, THIS_YEAR);

    await expect(
      yearGoals.getByRole('region', { name: 'Copy goals' }),
    ).toHaveCount(0);
    await expect(
      yearGoals.getByText(/Add your first goal below/),
    ).toBeVisible();
    await expect(
      yearGoals.getByRole('region', { name: 'Add a goal' }),
    ).toBeVisible();
  });
});
