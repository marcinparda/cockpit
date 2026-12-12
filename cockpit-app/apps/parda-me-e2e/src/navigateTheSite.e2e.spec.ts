import { expect, test } from '@playwright/test';

test.describe('Navigate the site', () => {
  test('a visitor landing on / reaches every section through the nav', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page).toHaveURL('/about');
    await expect(
      page.getByRole('heading', { name: 'Marcin Parda' }),
    ).toBeVisible();

    const nav = page.getByRole('navigation');
    await nav.getByRole('link', { name: 'Work' }).click();
    await expect(page).toHaveURL('/work');
    await expect(
      page.getByRole('heading', { name: 'What I do as a developer?' }),
    ).toBeVisible();

    await nav.getByRole('link', { name: 'Blog' }).click();
    await expect(page).toHaveURL('/blog');
    await expect(
      page.getByRole('heading', { name: 'Blogposts' }),
    ).toBeVisible();

    await nav.getByRole('link', { name: 'News' }).click();
    await expect(page).toHaveURL('/newsletter');
    await expect(
      page.getByRole('heading', { name: 'News', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /First issue/ })).toBeVisible();
  });

  test('a visitor opening an unknown path gets a 404 page', async ({
    page,
  }) => {
    const response = await page.goto('/no-such-page/');

    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();
    await expect(page.getByRole('navigation')).toBeVisible();
  });

  test.describe('without JavaScript', () => {
    // The 404 page must be in the static fallback HTML, not only drawn once the app hydrates.
    test.use({ javaScriptEnabled: false });

    test('a visitor opening an unknown path still gets the 404 page', async ({
      page,
    }) => {
      const response = await page.goto('/blog/no-such-post/');

      expect(response?.status()).toBe(404);
      await expect(page).toHaveTitle('Page not found');
      await expect(
        page.getByRole('heading', { name: 'Page not found' }),
      ).toBeVisible();
    });
  });
});
