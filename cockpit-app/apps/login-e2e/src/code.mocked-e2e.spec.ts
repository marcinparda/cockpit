import { expect, test } from '@playwright/test';
import { mockApi, REDIRECT_URI } from './api';

const LOGIN = `/?redirect_uri=${encodeURIComponent(REDIRECT_URI)}`;

const requested = () => ({
  status: 200,
  body: {
    detail: 'If that email has an account, a link is on its way',
    request_id: 'req-1',
  },
});

test.describe('Sign in by code', () => {
  test('request a link, type the code on the same page and land on redirect_uri', async ({
    page,
  }) => {
    const { calls } = await mockApi(page, {
      request: requested,
      'redeem-code': () => ({
        status: 200,
        body: { detail: 'Login successful', redirect_uri: REDIRECT_URI },
      }),
    });

    await page.goto(LOGIN);
    await page.getByRole('button', { name: 'Login with email' }).click();
    await page.getByLabel('Email').fill('owner@parda.me');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Sign in with code' }).click();

    await page.waitForURL(REDIRECT_URI);
    expect(calls['redeem-code']).toEqual([
      { request_id: 'req-1', code: '123456' },
    ]);
  });

  test('five wrong codes cancel the request and ask for a new link', async ({
    page,
  }) => {
    const { calls } = await mockApi(page, {
      request: requested,
      'redeem-code': (call) =>
        call < 5
          ? { status: 400, body: { detail: 'code_wrong' } }
          : { status: 410, body: { detail: 'link_cancelled' } },
    });

    await page.goto(LOGIN);
    await page.getByRole('button', { name: 'Login with email' }).click();
    await page.getByLabel('Email').fill('owner@parda.me');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();

    // Each attempt waits until its answer is in and the form has reset: the alert from the attempt
    // before is still on screen, and a code typed earlier is cleared by the reset.
    const code = page.getByLabel('6-digit code');
    for (let attempt = 1; attempt <= 5; attempt++) {
      await code.fill('000000');
      await page.getByRole('button', { name: 'Sign in with code' }).click();
      await expect.poll(() => calls['redeem-code']?.length).toBe(attempt);
      if (attempt < 5) {
        await expect(page.getByText(/That code is wrong/)).toBeVisible();
        await expect(code).toBeEnabled();
        await expect(code).toHaveValue('');
      }
    }

    await expect(page.getByText(/Request a new link/)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Resend the link' }),
    ).toBeVisible();
  });
});
