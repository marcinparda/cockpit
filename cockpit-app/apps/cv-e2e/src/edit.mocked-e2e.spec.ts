import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import { firstSummaryParagraph, preview } from './cv';

test.describe('Edit and save the CV', () => {
  test('when the save fails, a generic error shows and the edits are kept', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    const summary = 'Kept although the save failed.';

    // The real stack can't fail a save on demand: only the CV's section writes are faked,
    // so nothing reaches the seeded base CV.
    await page.route('**/api/v1/store/base/cv/*', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Redis connection refused' }),
          })
        : route.fallback(),
    );

    const paragraph = await firstSummaryParagraph(page);
    await paragraph.fill(summary);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(
      page.getByText("Couldn't save the CV. Please try again."),
    ).toBeVisible();
    await expect(page.getByText('Redis connection refused')).toHaveCount(0);
    await expect(paragraph).toHaveValue(summary);
    await expect(preview(page)).toContainText(summary);
  });
});
