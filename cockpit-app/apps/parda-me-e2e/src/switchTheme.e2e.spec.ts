import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Tailwind's slate-900, which Chrome reports in oklch.
const darkBackground = /^oklch\(0\.208 /;

function themeToggle(page: Page) {
  return page
    .getByRole('banner')
    .getByRole('button', { name: 'Toggle dark mode' });
}

/** The toggle shows a moon while the page is light and a sun while it is dark. */
async function expectToggleIcon(page: Page, icon: 'moon' | 'sun') {
  const other = icon === 'moon' ? 'sun' : 'moon';
  await expect(themeToggle(page).locator(`svg.lucide-${icon}`)).toBeVisible();
  await expect(themeToggle(page).locator(`svg.lucide-${other}`)).toBeHidden();
}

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
      await expectToggleIcon(page, 'sun');
    });

    test('a visitor switches to light and keeps it after a reload', async ({
      page,
    }) => {
      await page.goto('/about');

      await themeToggle(page).click();
      await expect(page.locator('body')).not.toHaveCSS(
        'background-color',
        darkBackground,
      );
      await expectToggleIcon(page, 'moon');

      await page.reload();
      await expect(page.locator('body')).not.toHaveCSS(
        'background-color',
        darkBackground,
      );
      await expectToggleIcon(page, 'moon');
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

  test('a visitor switches to dark and keeps it across pages and a reload', async ({
    page,
  }) => {
    await page.goto('/blog');
    await expect(page.locator('body')).not.toHaveCSS(
      'background-color',
      darkBackground,
    );
    await expectToggleIcon(page, 'moon');

    await themeToggle(page).click();
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      darkBackground,
    );
    await expectToggleIcon(page, 'sun');

    await page.getByRole('link', { name: /Code post/ }).click();
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      darkBackground,
    );

    await page.reload();
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      darkBackground,
    );
    await expectToggleIcon(page, 'sun');
  });
});
