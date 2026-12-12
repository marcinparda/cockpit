import { expect, test } from '@playwright/test';

test.describe('Read a Mermaid post', () => {
  // No JavaScript: the diagram must already be in the prerendered HTML, not drawn in the browser.
  test.use({ javaScriptEnabled: false });

  test('a visitor sees the diagram as an SVG on first paint', async ({
    page,
  }) => {
    await page.goto('/blog/mermaid-post/');

    const diagram = page.locator('img[src^="data:image/svg+xml"]');
    await expect(diagram).toBeVisible();
    await expect
      .poll(() => diagram.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });
});
