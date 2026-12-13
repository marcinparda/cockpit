import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';

test.describe('Favorite a Tile', () => {
  test('when the favorite save fails, the star rolls back and an error toast shows', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    await expect(page.getByRole('link', { name: /^Twodo/ })).toBeVisible();

    // The real stack can't fail a favorite save on demand: only this request is faked.
    await page.route('**/api/v1/dashboard/tiles/*/favorite', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'boom' }),
      }),
    );

    await page.getByRole('button', { name: 'Add Twodo to favorites' }).click();

    await expect(
      page.getByText('Could not add Twodo to favorites'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Add Twodo to favorites' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });
});
