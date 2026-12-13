import { expect, type Page } from '@playwright/test';

import { API_URL } from './habits';

const SETTINGS_URL = `${API_URL}/settings`;

/** Sets the reminder time through the API with the logged-in page's Session cookies. */
export async function setReminder(page: Page, time: string): Promise<void> {
  const response = await page.request.patch(SETTINGS_URL, {
    data: { reminder_time: time, timezone: 'UTC' },
  });
  expect(response.ok()).toBe(true);
}

/** Leaves the user's reminder cleared, so a test's time never reaches the next test. */
export async function clearReminder(page: Page): Promise<void> {
  await page.request.patch(SETTINGS_URL, { data: { reminder_time: null } });
}
