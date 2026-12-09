import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import {
  getEntryData,
  openCategory,
  putEntry,
  replaceJson,
  uniqueEntryKey,
} from './store';

test.describe('Create', () => {
  test('a new entry appears in the list', async ({ page }) => {
    const existing = uniqueEntryKey('create');
    const created = { ...existing, key: 'created' };
    await logInAsAdmin(page);
    await putEntry(page, existing, { note: 'already here' });
    await page.reload();

    await openCategory(page, existing);
    await page
      .getByRole('button', { name: `New entry in ${existing.category}` })
      .click();
    await page
      .getByRole('textbox', { name: 'Key', exact: true })
      .fill(created.key);
    await replaceJson(page, '{"note": "created"}');
    await page.getByRole('button', { name: 'Create', exact: true }).click();

    await expect(
      page.getByRole('button', { name: created.key, exact: true }),
    ).toBeVisible();
    expect(await getEntryData(page, created)).toEqual({ note: 'created' });
  });

  test('invalid JSON shows an error and nothing is created', async ({
    page,
  }) => {
    const existing = uniqueEntryKey('create');
    const rejected = { ...existing, key: 'rejected' };
    await logInAsAdmin(page);
    await putEntry(page, existing, { note: 'already here' });
    await page.reload();

    await openCategory(page, existing);
    await page
      .getByRole('button', { name: `New entry in ${existing.category}` })
      .click();
    await page
      .getByRole('textbox', { name: 'Key', exact: true })
      .fill(rejected.key);
    await replaceJson(page, 'not json');
    await page.getByRole('button', { name: 'Create', exact: true }).click();

    await expect(page.getByText('Invalid JSON')).toBeVisible();
    await expect(
      page.getByRole('button', { name: rejected.key, exact: true }),
    ).toHaveCount(0);
    expect(await getEntryData(page, rejected)).toBeUndefined();
  });
});
