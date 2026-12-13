import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import {
  createPreset,
  firstSummaryParagraph,
  preview,
  selectedPresetId,
  uniquePresetLabel,
} from './cv';

test.describe('Edit and save the CV', () => {
  test('when the save fails, a generic error shows and the edits are kept', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    await createPreset(page, uniquePresetLabel('save-fails'));
    const paragraph = await firstSummaryParagraph(page);
    const seeded = await paragraph.inputValue();
    const summary = 'Kept although the save failed.';

    // The real stack can't fail a save on demand: only the preset's Summary write is faked.
    const summaryUrl = `**/api/v1/store/${selectedPresetId(page)}/cv/summary`;
    await page.route(summaryUrl, (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Redis connection refused' }),
          })
        : route.fallback(),
    );

    await paragraph.fill(summary);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(
      page.getByText("Couldn't save the CV. Please try again."),
    ).toBeVisible();
    await expect(page.getByText('Redis connection refused')).toHaveCount(0);
    await expect(paragraph).toHaveValue(summary);
    await expect(preview(page)).toContainText(summary);
    await expect(page.getByLabel('Unsaved changes')).toBeVisible();

    // Nothing was written: after a reload the preset still shows what it started with.
    await page.unroute(summaryUrl);
    await page.reload();
    await expect(await firstSummaryParagraph(page)).toHaveValue(seeded);
  });
});
