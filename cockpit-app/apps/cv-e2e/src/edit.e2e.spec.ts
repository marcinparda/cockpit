import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import {
  createPreset,
  firstSummaryParagraph,
  preview,
  uniquePresetLabel,
} from './cv';

test.describe('Edit and save the CV', () => {
  test('a changed section shows in the preview, saves, and is still there after a reload', async ({
    page,
  }) => {
    await logInAsAdmin(page);
    // Edits go to a preset of the test's own: the seeded base CV stays as it is.
    await createPreset(page, uniquePresetLabel('edit'));
    const summary = 'Edited by the Edit and save the CV journey.';

    const paragraph = await firstSummaryParagraph(page);
    await paragraph.fill(summary);
    await expect(preview(page)).toContainText(summary);

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Unsaved changes')).toHaveCount(0);

    await page.reload();
    await expect(await firstSummaryParagraph(page)).toHaveValue(summary);
    await expect(preview(page)).toContainText(summary);
  });
});
