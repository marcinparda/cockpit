import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import { getEntryData, openEntry, putEntry, uniqueEntryKey } from './store';

test.describe('Delete', () => {
  test('when the API fails, a generic error shows and the entry stays', async ({
    page,
  }) => {
    const entry = uniqueEntryKey('delete');
    await logInAsAdmin(page);
    await putEntry(page, entry, { note: 'keep me' });
    await page.reload();

    // The real stack can't fail a delete on demand: only this request is faked.
    await page.route('**/api/v1/store/**', (route) =>
      route.request().method() === 'DELETE'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Redis connection refused' }),
          })
        : route.fallback(),
    );

    await openEntry(page, entry);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();

    await expect(
      page.getByText("Couldn't delete the entry. Please try again."),
    ).toBeVisible();
    await expect(page.getByText('Redis connection refused')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: entry.key, exact: true }),
    ).toBeVisible();
    expect(await getEntryData(page, entry)).toEqual({ note: 'keep me' });
  });
});
