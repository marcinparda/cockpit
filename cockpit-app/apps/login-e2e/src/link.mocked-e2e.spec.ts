import { expect, test } from '@playwright/test';
import { mockApi, REDIRECT_URI } from './api';

const LOGIN = `/?redirect_uri=${encodeURIComponent(REDIRECT_URI)}`;

test.describe('Sign in by link', () => {
  test('request a link, open it, click Sign in and land on redirect_uri', async ({
    page,
  }) => {
    const { calls } = await mockApi(page, {
      request: () => ({
        status: 200,
        body: {
          detail: 'If that email has an account, a link is on its way',
          request_id: 'req-1',
        },
      }),
      preview: () => ({ status: 200, body: { email_hint: 'o…@…' } }),
      redeem: () => ({
        status: 200,
        body: { detail: 'Login successful', redirect_uri: REDIRECT_URI },
      }),
    });

    await page.goto(LOGIN);
    await page.getByRole('button', { name: 'Login with email' }).click();
    await page.getByLabel('Email').fill('owner@parda.me');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByText('Check your email')).toBeVisible();
    expect(calls['request']).toEqual([
      { email: 'owner@parda.me', redirect_uri: REDIRECT_URI },
    ]);

    // The emailed link opens a new page, as it would on another device.
    await page.goto('/magic-link?token=the-token');
    await expect(
      page.getByText('Sign in as o…@… on this device'),
    ).toBeVisible();
    expect(calls['redeem']).toBeUndefined();

    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await page.waitForURL(REDIRECT_URI);
    expect(calls['redeem']).toEqual([{ token: 'the-token' }]);
  });

  for (const [reason, message] of [
    ['link_expired', 'This link has expired.'],
    ['link_used', 'This link was already used.'],
  ] as const) {
    test(`an ${reason.replace('link_', '')} link says so and leads back to login`, async ({
      page,
    }) => {
      await mockApi(page, {
        preview: () => ({ status: 410, body: { detail: reason } }),
      });

      await page.goto('/magic-link?token=old-token');

      await expect(page.getByText(message)).toBeVisible();
      await page.getByRole('button', { name: 'Return to login' }).click();
      await expect(page.getByText('Login to Cockpit')).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Login with email' }),
      ).toBeVisible();
    });
  }
});
