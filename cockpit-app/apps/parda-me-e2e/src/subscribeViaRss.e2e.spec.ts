import { expect, test, type APIRequestContext } from '@playwright/test';

/** The feed's item links, after checking it parses as an RSS 2.0 document. */
async function feedLinks(
  request: APIRequestContext,
  path: string,
): Promise<string[]> {
  const response = await request.get(path);
  expect(response.ok()).toBe(true);
  const xml = await response.text();
  expect(xml).toMatch(
    /^<\?xml version="1.0" encoding="UTF-8"\?><rss version="2.0"><channel>/,
  );
  expect(xml).toMatch(/<\/channel><\/rss>$/);
  return [...xml.matchAll(/<item>.*?<link>(.*?)<\/link>.*?<\/item>/g)].map(
    ([, link]) => link,
  );
}

test.describe('Subscribe via RSS', () => {
  test('both feeds parse as RSS and every item opens a real page', async ({
    page,
    request,
  }) => {
    const blogLinks = await feedLinks(request, '/blog.xml');
    const newsLinks = await feedLinks(request, '/news.xml');

    expect(blogLinks).toEqual([
      'https://parda.me/blog/code-post/',
      'https://parda.me/blog/mermaid-post/',
    ]);
    expect(newsLinks).toEqual(['https://parda.me/newsletters/first-issue/']);

    for (const link of [...blogLinks, ...newsLinks]) {
      const response = await page.goto(new URL(link).pathname);
      expect(response?.status(), link).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(
        'Page not found',
      );
    }
  });

  test('the feeds also parse in the browser as XML documents', async ({
    page,
  }) => {
    await page.goto('/about');

    const roots = await page.evaluate(async () =>
      Promise.all(
        ['/blog.xml', '/news.xml'].map(async (path) => {
          const doc = new DOMParser().parseFromString(
            // eslint-disable-next-line @nx/workspace-no-raw-fetch -- reads the static RSS file in the browser, not the API.
            await (await fetch(path)).text(),
            'application/xml',
          );
          return doc.querySelector('parsererror')
            ? 'parsererror'
            : doc.documentElement.nodeName;
        }),
      ),
    );

    expect(roots).toEqual(['rss', 'rss']);
  });
});
