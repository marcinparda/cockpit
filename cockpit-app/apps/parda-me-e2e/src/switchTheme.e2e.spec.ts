import { expect, test } from '@playwright/test';

// Tailwind's slate-900, which Chrome reports in oklch.
const darkBackground = /^oklch\(0\.208 /;

test.describe('Switch the theme', () => {
  test.describe('with a dark system setting', () => {
    test.use({ colorScheme: 'dark' });

    test('a visitor with nothing saved sees the page dark on first paint', async ({
      page,
    }) => {
      await page.goto('/about');

      await expect(page.locator('body')).toHaveCSS(
        'background-color',
        darkBackground,
      );
    });
  });

  test.describe('without JavaScript', () => {
    test.use({ colorScheme: 'dark', javaScriptEnabled: false });

    test('a visitor still gets the system theme', async ({ page }) => {
      await page.goto('/about');

      await expect(page.locator('body')).toHaveCSS(
        'background-color',
        darkBackground,
      );
    });
  });

  test('a visitor picks dark and keeps it across pages and a reload', async ({
    page,
  }) => {
    await page.goto('/blog');
    await expect(page.locator('body')).not.toHaveCSS(
      'background-color',
      darkBackground,
    );

    await page.getByRole('button', { name: 'Dark' }).click();
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      darkBackground,
    );

    await page.getByRole('main').getByRole('link').first().click();
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      darkBackground,
    );

    await page.reload();
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      darkBackground,
    );
    await expect(page.getByRole('button', { name: 'Dark' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
