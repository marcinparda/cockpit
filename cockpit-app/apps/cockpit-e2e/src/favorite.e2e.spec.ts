import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';

test.describe('Favorite a Tile', () => {
  test('a starred Tile moves to the front and stays there after a reload', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    const tiles = page.locator('a[target="_blank"]');
    await expect(tiles).toHaveCount(9);
    // The admin's favorites outlive a run on a reused stack: start with Storybook unstarred.
    const unstar = page.getByRole('button', {
      name: 'Remove Storybook from favorites',
    });
    if (await unstar.isVisible()) {
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/favorite') && r.request().method() === 'DELETE',
        ),
        unstar.click(),
      ]);
    }
    // Storybook is near the end of the seeded order, so moving to the front is a visible change.
    await expect(tiles.first()).not.toContainText('Storybook');

    await page
      .getByRole('button', { name: 'Add Storybook to favorites' })
      .click();

    await expect(tiles.first()).toContainText('Storybook');
    await page.reload();
    await expect(tiles.first()).toContainText('Storybook');
    await expect(
      page.getByRole('button', { name: 'Remove Storybook from favorites' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
