import { expect, test } from '@playwright/test';

const PUBLIC_CV_URL = 'https://parda.me/cv.pdf';

test.describe('Visit the CV logged out', () => {
  test('an anonymous visitor is sent to the public CV PDF, never to Login', async ({
    page,
  }) => {
    // No test fetches the real parda.me: the public CV is answered here.
    await page.route(PUBLIC_CV_URL, (route) =>
      route.fulfill({ status: 200, contentType: 'text/plain', body: 'CV' }),
    );
    const visited: string[] = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) visited.push(frame.url());
    });

    await page.goto('/');

    await expect(page).toHaveURL(PUBLIC_CV_URL);
    expect(visited.some((url) => url.includes('localhost:4202'))).toBe(false);
  });
});
