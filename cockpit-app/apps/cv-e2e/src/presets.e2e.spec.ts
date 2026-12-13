import { expect, test } from '@playwright/test';
import { logInAsAdmin } from './login';
import {
  choosePreset,
  createPreset,
  firstSummaryParagraph,
  presetList,
  presetPicker,
  saveSummary,
  uniquePresetLabel,
} from './cv';

test.describe('Work with presets', () => {
  test.beforeEach(async ({ page }) => {
    await logInAsAdmin(page);
  });

  test('a created preset is selected, and the editor switches between presets', async ({
    page,
  }) => {
    const label = uniquePresetLabel('switch');
    const baseSummary = await (await firstSummaryParagraph(page)).inputValue();
    const presetSummary = 'Only in the switch preset.';

    await createPreset(page, label);
    await expect(page).toHaveURL(/\?preset=e2e-switch-/);
    await saveSummary(page, presetSummary);

    await choosePreset(page, 'Base');
    await expect(presetPicker(page)).toHaveText('Base');
    await expect(page).not.toHaveURL(/preset=/);
    await expect(await firstSummaryParagraph(page)).toHaveValue(baseSummary);

    await choosePreset(page, label);
    await expect(presetPicker(page)).toHaveText(label);
    await expect(await firstSummaryParagraph(page)).toHaveValue(presetSummary);
  });

  test('switching with unsaved changes asks first, and Discard changes switches', async ({
    page,
  }) => {
    const label = uniquePresetLabel('discard');
    await createPreset(page, label);
    const paragraph = await firstSummaryParagraph(page);
    const seeded = await paragraph.inputValue();
    await paragraph.fill('Discarded when switching.');

    await choosePreset(page, 'Base');

    const dialog = page.getByRole('alertdialog', { name: 'Unsaved changes' });
    await expect(dialog).toContainText('Switching to Base');
    await dialog.getByRole('button', { name: 'Discard changes' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(presetPicker(page)).toHaveText('Base');
    await expect(paragraph).toHaveValue(seeded);
  });

  test('cancelling the unsaved-changes dialog keeps the edits and the current preset', async ({
    page,
  }) => {
    const label = uniquePresetLabel('stay');
    await createPreset(page, label);
    const edited = 'Kept after cancelling the switch.';
    const paragraph = await firstSummaryParagraph(page);
    await paragraph.fill(edited);

    await choosePreset(page, 'Base');

    const dialog = page.getByRole('alertdialog', { name: 'Unsaved changes' });
    await dialog.getByRole('button', { name: 'Stay here' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(presetPicker(page)).toContainText(label);
    await expect(paragraph).toHaveValue(edited);
  });

  test('an archived preset disappears from the preset list', async ({
    page,
  }) => {
    const label = uniquePresetLabel('archive');
    await createPreset(page, label);

    await presetPicker(page).click();
    await presetList(page)
      .getByRole('button', { name: `Archive ${label}` })
      .click();

    await expect(
      presetList(page).getByRole('option', { name: label }),
    ).toHaveCount(0);

    await page.reload();
    await presetPicker(page).click();
    await expect(presetList(page).getByRole('option')).not.toHaveCount(0);
    await expect(
      presetList(page).getByRole('option', { name: label }),
    ).toHaveCount(0);
  });
});
