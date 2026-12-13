import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';

test.describe('Open the Dashboard', () => {
  test('after logging in, the Tile grid shows and each Tile links to its App', async ({
    page,
  }) => {
    await logInAsAdmin(page);

    // The seeded Tile catalog: the admin sees all of it.
    const tiles = page.locator('a[target="_blank"]');
    await expect(tiles).toHaveCount(7);
    await expect(
      page.getByRole('link', { name: /^Storybook/ }),
    ).toHaveAttribute('href', /^https:\/\/storybook\./);
    for (const tile of await tiles.all()) {
      await expect(tile).toHaveAttribute('href', /^https?:\/\/\S+/);
    }
  });

  test('a logged-out user opening the Dashboard is sent to Login', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page).toHaveURL(/localhost:4202/);
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});
