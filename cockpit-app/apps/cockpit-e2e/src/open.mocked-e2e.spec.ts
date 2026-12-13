import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';

test.describe('Open the Dashboard', () => {
  test('when the Tiles request fails, an error with Retry shows, and Retry loads the grid', async ({
    page,
  }) => {
    // The real stack can't fail the Tiles load on demand: only this request is faked.
    await page.route('**/api/v1/dashboard/tiles', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'boom' }),
          })
        : route.fallback(),
    );
    await logInAsAdmin(page);

    // The query client retries a failed load three times (about 7s of backoff) before it gives up.
    await expect(page.getByText('Could not load your Tiles.')).toBeVisible({
      timeout: 20_000,
    });

    await page.unroute('**/api/v1/dashboard/tiles');
    await page.getByRole('button', { name: 'Retry' }).click();

    await expect(page.getByText('Could not load your Tiles.')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Storybook/ })).toBeVisible();
  });
});
