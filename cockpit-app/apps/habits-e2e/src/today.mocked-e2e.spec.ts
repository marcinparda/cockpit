import { expect, test } from '@playwright/test';
import { API_URL, avoidMidnight, todayKey } from './habits';
import { logInAsAdmin } from './login';

const SETTINGS_URL = `**${new URL(API_URL).pathname}/settings`;

test.describe('Open Habits with a different device timezone', () => {
  test('the report period ends today in the saved timezone', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);

    // The browser runs in UTC; Kiritimati (UTC+14) is already on the next day for 14 hours.
    // The stack can't hold a second timezone for the admin, so only this response is faked.
    await page.route(SETTINGS_URL, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              id: '00000000-0000-4000-8000-000000000001',
              user_id: '00000000-0000-4000-8000-000000000002',
              notifications_enabled: false,
              reminder_time: null,
              timezone: 'Pacific/Kiritimati',
            }),
          })
        : route.fallback(),
    );

    const kiritimatiToday = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Pacific/Kiritimati',
    }).format(new Date());

    await page.goto('/report');
    await expect(page.getByLabel('To', { exact: true })).toHaveValue(
      kiritimatiToday,
    );
  });

  test('when Settings fail to load, the page stays usable on the device day', async ({
    page,
  }) => {
    await avoidMidnight();
    await logInAsAdmin(page);
    await page.route(SETTINGS_URL, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Database unavailable' }),
          })
        : route.fallback(),
    );

    await page.goto('/report');
    // The query retries a failing read once (about 1 s) before the page falls back to the device day.
    await expect(page.getByLabel('To', { exact: true })).toHaveValue(
      todayKey(),
      { timeout: 10_000 },
    );
  });
});
