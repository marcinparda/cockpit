import { expect, test } from '@playwright/test';

test.describe('Read a post', () => {
  test('a visitor opens a post from the blog and sees its title, date and highlighted code', async ({
    page,
  }) => {
    await page.goto('/blog');
    await expect(page.getByRole('link', { name: /Draft post/ })).toHaveCount(0);

    await page.getByRole('link', { name: /Code post/ }).click();

    await expect(page).toHaveURL('/blog/code-post/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Code post' }),
    ).toBeVisible();
    await expect(page.getByText('Jan 15 2025')).toBeVisible();
    const code = page.locator('pre.shiki');
    await expect(code).toContainText('const answer: number = 42;');
    await expect(code.locator('span[style*="color"]').first()).toBeVisible();
  });

  test('a visitor opening a post that does not exist gets a 404 page', async ({
    page,
  }) => {
    const response = await page.goto('/blog/does-not-exist/');

    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();
  });
});
