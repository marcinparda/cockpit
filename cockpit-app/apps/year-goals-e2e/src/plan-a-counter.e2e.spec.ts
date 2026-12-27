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

test.describe('Plan a counter and add progress', () => {
  test('a User adds "30 films", taps +1 and sees "1 of 30"', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);

    await yearGoals
      .getByRole('link', { name: 'Plan the year' })
      .first()
      .click();
    await yearGoals.getByLabel('Name', { exact: true }).fill('30 films');
    await yearGoals.getByLabel('Target').fill('30');
    await yearGoals.getByRole('button', { name: 'Add goal' }).click();
    await expect(
      yearGoals.getByRole('button', { name: 'Edit 30 films' }),
    ).toBeVisible();

    await yearGoals
      .getByRole('link', { name: 'Year', exact: true })
      .first()
      .click();
    await yearGoals
      .getByRole('button', { name: '+1 30 films', exact: true })
      .click();
    await expect(yearGoals.getByRole('img', { name: '1 of 30' })).toBeVisible();

    await yearGoals.getByRole('button', { name: 'Undo +1 30 films' }).click();
    await expect(yearGoals.getByRole('img', { name: '0 of 30' })).toBeVisible();

    // Leave no goal behind: the other journeys share this User's data.
    await yearGoals
      .getByRole('link', { name: 'Plan the year' })
      .first()
      .click();
    await yearGoals.getByRole('button', { name: 'Delete 30 films' }).click();
    await yearGoals
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(yearGoals.getByText('No goals planned')).toBeVisible();
  });

  test('a goal saved without a target says what is missing', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);

    await yearGoals
      .getByRole('link', { name: 'Plan the year' })
      .first()
      .click();
    await yearGoals.getByLabel('Name', { exact: true }).fill('30 films');
    await yearGoals.getByRole('button', { name: 'Add goal' }).click();

    await expect(yearGoals.getByText('Target is required')).toBeVisible();
    await expect(yearGoals.getByText('No goals planned')).toBeVisible();
  });
});
