import { expect, test, type Page } from '@playwright/test';
import { createHabit, listHabits, todayRow, uniqueHabitName } from './habits';
import { logInAsAdmin } from './login';

async function openCreationSheet(page: Page) {
  await page.goto('/habits');
  await page.getByRole('button', { name: 'Add habit' }).click();
}

test.describe('Create a Habit', () => {
  test('a new Habit shows on the Habits page and on Today', async ({
    page,
  }) => {
    const name = uniqueHabitName('create');
    await logInAsAdmin(page);

    await openCreationSheet(page);
    await page.getByLabel('Habit Name').fill(name);
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Boolean (yes/no)' }).click();
    await page.getByRole('button', { name: 'Add Habit', exact: true }).click();

    await expect(
      page.getByRole('button', { name: `View stats for ${name}` }),
    ).toBeVisible();
    await page.goto('/');
    await expect(todayRow(page, { name })).toBeVisible();
  });

  test('submitting without a name shows an error and creates nothing', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    await createHabit(page, uniqueHabitName('create'));
    const before = (await listHabits(page)).length;

    await openCreationSheet(page);
    await page.getByRole('button', { name: 'Add Habit', exact: true }).click();

    await expect(page.getByText('Name is required')).toBeVisible();
    expect((await listHabits(page)).length).toBe(before);
  });
});
