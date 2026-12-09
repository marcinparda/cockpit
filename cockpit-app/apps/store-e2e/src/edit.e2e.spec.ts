import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import {
  getEntryData,
  openEntry,
  putEntry,
  replaceJson,
  uniqueEntryKey,
} from './store';

test.describe('Edit', () => {
  test('an edited entry keeps the change after a reload', async ({ page }) => {
    const entry = uniqueEntryKey('edit');
    await logInAsAdmin(page);
    await putEntry(page, entry, { note: 'before' });
    await page.reload();

    await openEntry(page, entry);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await replaceJson(page, '{"note": "after"}');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Edit', exact: true }),
    ).toBeVisible();

    await page.reload();
    await openEntry(page, entry);
    await expect(page.locator('.view-lines')).toContainText('after');
    expect(await getEntryData(page, entry)).toEqual({ note: 'after' });
  });

  test('invalid JSON shows an error and the entry is unchanged', async ({
    page,
  }) => {
    const entry = uniqueEntryKey('edit');
    await logInAsAdmin(page);
    await putEntry(page, entry, { note: 'before' });
    await page.reload();

    await openEntry(page, entry);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await replaceJson(page, 'not json');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByText('Invalid JSON')).toBeVisible();
    expect(await getEntryData(page, entry)).toEqual({ note: 'before' });
  });
});
