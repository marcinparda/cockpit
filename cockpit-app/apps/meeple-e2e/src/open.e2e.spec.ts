import { expect, test } from '@playwright/test';
import { logInOnDashboard } from './login';

test.describe('Open Meeple', () => {
  test('from its Tile, then offline: the home screen is still there', async ({
    page,
    context,
  }) => {
    await logInOnDashboard(page);

    const popup = page.waitForEvent('popup');
    await page.getByRole('link', { name: /^Meeple/ }).click();
    const meeple = await popup;
    await meeple.waitForLoadState();
    await expect(
      meeple
        .getByRole('link', { name: /^Settings/, includeHidden: false })
        .first(),
    ).toBeVisible();

    // The service worker caches the App after the first visit.
    await meeple.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await meeple.reload();
    await expect
      .poll(() => meeple.evaluate(() => !!navigator.serviceWorker.controller))
      .toBe(true);

    await context.setOffline(true);
    await meeple.reload();

    await expect(
      meeple.getByRole('link', { name: /^Settings/ }).first(),
    ).toBeVisible();
    await meeple
      .getByRole('link', { name: /^Settings/ })
      .first()
      .click();
    await expect(meeple.getByRole('switch', { name: 'Sound' })).toBeVisible();
  });
});
