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

async function planAverage(yearGoals: Page) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByLabel('Name', { exact: true }).fill('YouTube');
  await yearGoals.getByLabel('Type').selectOption('average');
  await yearGoals.getByLabel('Direction').selectOption('at_most');
  await yearGoals.getByLabel('Format').selectOption('duration');
  await yearGoals.getByLabel('Target').fill('1h');
  await yearGoals.getByRole('button', { name: 'Add goal' }).click();
  await expect(
    yearGoals.getByRole('button', { name: 'Edit YouTube' }),
  ).toBeVisible();
}

async function deleteAverage(yearGoals: Page) {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByRole('button', { name: 'Delete YouTube' }).click();
  await yearGoals.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(yearGoals.getByText('No goals planned')).toBeVisible();
}

test.describe('Follow an average', () => {
  test('a User plans "at most 1h", records 50 minutes and sees one successful month', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planAverage(yearGoals);

    await yearGoals
      .getByRole('link', { name: 'Month', exact: true })
      .first()
      .click();
    await yearGoals.getByLabel('Value YouTube').fill('50m');
    await yearGoals.getByRole('button', { name: /^Save / }).click();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    const card = yearGoals.getByRole('article', { name: 'YouTube' });
    await expect(card.getByText('50m')).toBeVisible();
    await expect(card.getByText(/target at most 1h/)).toBeVisible();
    await expect(card.getByText(/^1 of \d+ months$/)).toBeVisible();

    await deleteAverage(yearGoals);
  });

  test('a value that is not a duration says what format is expected', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planAverage(yearGoals);

    await yearGoals
      .getByRole('link', { name: 'Month', exact: true })
      .first()
      .click();
    await yearGoals.getByLabel('Value YouTube').fill('a lot');
    await yearGoals.getByRole('button', { name: /^Save / }).click();

    await expect(
      yearGoals.getByText('Enter a duration such as 1h 30m or 50m'),
    ).toBeVisible();

    await deleteAverage(yearGoals);
  });
});
