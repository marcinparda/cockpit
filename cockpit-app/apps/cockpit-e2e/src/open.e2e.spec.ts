import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';

test.describe('Open the Dashboard', () => {
  test('after logging in, the Tile grid shows and each Tile links to its App', async ({
    page,
  }) => {
    await logInAsAdmin(page);

    // The seeded Tile catalog: the admin sees all of it.
    const tiles = page.locator('a[target="_blank"]');
    await expect(tiles).toHaveCount(9);
    // The dev URLs of `TILE_URLS` in cockpit-api/src/core/config.py.
    const hrefs: Record<string, string> = {
      Syncthing: 'http://localhost:8384/',
      Twodo: 'https://twodo.parda.me',
      'Actual budget': 'https://budget.parda.me',
      CV: 'http://localhost:4204',
      'Redis Store': 'http://localhost:4205',
      Habits: 'http://localhost:4208',
      Meeple: 'http://localhost:4209',
      'Year Goals': 'http://localhost:4210',
      Storybook: 'https://storybook.parda.me',
    };
    for (const [name, href] of Object.entries(hrefs)) {
      await expect(
        page.getByRole('link', { name: new RegExp(`^${name}`) }),
      ).toHaveAttribute('href', href);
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
