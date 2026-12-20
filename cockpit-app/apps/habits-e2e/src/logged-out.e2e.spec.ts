import { expect, test } from '@playwright/test';

test.describe('Open Habits logged out', () => {
  test('without a Session, Habits sends you to Login', async ({ page }) => {
    await page.goto('/');

    await page.waitForURL(/localhost:4202/);
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});
