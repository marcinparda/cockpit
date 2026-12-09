import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import { getEntryData, openEntry, putEntry, uniqueEntryKey } from './store';

test.describe('Delete', () => {
  test('a deleted entry is gone from the list', async ({ page }) => {
    const entry = uniqueEntryKey('delete');
    await logInAsAdmin(page);
    await putEntry(page, entry, { note: 'delete me' });
    await page.reload();

    await openEntry(page, entry);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();

    await expect(
      page.getByRole('button', { name: entry.key, exact: true }),
    ).toHaveCount(0);
    expect(await getEntryData(page, entry)).toBeUndefined();
  });
});
