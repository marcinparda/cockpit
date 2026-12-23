import { expect, type Page } from '@playwright/test';
import { STORE_API_ENDPOINTS } from './endpoints';

/** The API the Store App calls in dev (`environments.apiUrl`). */
const API_URL = 'http://localhost:8000';

export interface StoreEntryKey {
  prefix: string;
  category: string;
  key: string;
}

/**
 * A key under its own prefix, so a test's entries never meet another test's or an earlier run's.
 * The journey name keeps the prefix readable in the PR clips.
 */
export function uniqueEntryKey(journey: string): StoreEntryKey {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return { prefix: `e2e-${journey}-${id}`, category: 'notes', key: 'entry' };
}

function entryUrl({ prefix, category, key }: StoreEntryKey): string {
  return `${API_URL}${STORE_API_ENDPOINTS.entry(prefix, category, key)}`;
}

/** Writes an entry through the API with the logged-in page's Session cookies. */
export async function putEntry(
  page: Page,
  entry: StoreEntryKey,
  data: unknown,
): Promise<void> {
  const response = await page.request.put(entryUrl(entry), {
    data: { type: 'object', tags: [], data },
  });
  expect(response.ok()).toBe(true);
}

/** Reads an entry's data through the API; `undefined` when the entry does not exist. */
export async function getEntryData(
  page: Page,
  entry: StoreEntryKey,
): Promise<unknown> {
  const response = await page.request.get(entryUrl(entry));
  if (response.status() === 404) return undefined;
  expect(response.ok()).toBe(true);
  return (await response.json()).data;
}

/** Expands the entry's prefix and category in the key list. */
export async function openCategory(
  page: Page,
  { prefix, category }: StoreEntryKey,
): Promise<void> {
  await page.getByRole('button', { name: prefix }).click();
  await page.getByRole('button', { name: category, exact: true }).click();
}

/** Expands the entry's prefix and category and opens the entry in the panel. */
export async function openEntry(
  page: Page,
  entry: StoreEntryKey,
): Promise<void> {
  await openCategory(page, entry);
  await page.getByRole('button', { name: entry.key, exact: true }).click();
}

/**
 * Replaces the JSON editor's text. The editor auto-closes quotes and brackets even for inserted
 * text, so whatever it added after the cursor is deleted.
 */
export async function replaceJson(page: Page, text: string): Promise<void> {
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
  await page.keyboard.press('Shift+ControlOrMeta+End');
  await page.keyboard.press('Delete');
}
