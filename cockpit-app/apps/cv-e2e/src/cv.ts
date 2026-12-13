import { expect, type Locator, type Page } from '@playwright/test';

/**
 * A preset name of its own, so a test's presets never meet another test's or an earlier run's.
 * The journey name keeps it readable in the PR clips.
 */
export function uniquePresetLabel(journey: string): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `e2e ${journey} ${id}`;
}

/** The button that opens the preset list; its name is the selected preset's label. */
export function presetPicker(page: Page): Locator {
  return page.locator('button[aria-haspopup="listbox"]');
}

/** The open preset list. */
export function presetList(page: Page): Locator {
  return page.getByRole('listbox', { name: 'Select preset' });
}

/** The rendered CV document in the preview panel. */
export function preview(page: Page): Locator {
  return page.locator('#cv-preview-content');
}

/** Creates a preset through the New Preset dialog; the editor switches to it. */
export async function createPreset(page: Page, label: string): Promise<void> {
  await presetPicker(page).click();
  await page.getByRole('button', { name: 'New Preset' }).click();
  await page.getByRole('textbox', { name: /^Name/ }).fill(label);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(presetPicker(page)).toContainText(label);
}

/** Picks a preset (or `Base`) from the preset list. */
export async function choosePreset(page: Page, label: string): Promise<void> {
  await presetPicker(page).click();
  await presetList(page)
    .getByRole('option')
    .filter({ hasText: new RegExp(`^${label}$`) })
    .click();
}

/** Opens the Summary section and returns its first paragraph field. */
export async function firstSummaryParagraph(page: Page): Promise<Locator> {
  await page.getByRole('tab', { name: 'Summary' }).click();
  return page.getByRole('textbox', { name: 'Paragraph 1', exact: true });
}
