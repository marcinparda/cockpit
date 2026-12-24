import { expect, test } from '@playwright/test';

test.describe('Open Meeple logged out', () => {
  test('without a Session, Meeple sends you to Login', async ({ page }) => {
    await page.goto('/');

    await page.waitForURL(/localhost:4202/);
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});
