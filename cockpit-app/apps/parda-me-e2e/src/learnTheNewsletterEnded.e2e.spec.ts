import { expect, test } from '@playwright/test';

test.describe('Learn the newsletter ended', () => {
  test('a visitor opening /newsletter sees the note above the archive and can still open an entry', async ({
    page,
  }) => {
    await page.goto('/newsletter');

    const note = page.getByText('This newsletter has ended.');
    const entry = page.getByRole('link', { name: /First issue/ });
    await expect(note).toBeVisible();
    for (const [name, href] of [
      ['Przeprogramowani', 'https://www.przeprogramowani.pl/'],
      ['The Pragmatic Engineer', 'https://newsletter.pragmaticengineer.com/'],
      ["Olaf Sulich's blog", 'https://www.olafsulich.pl/'],
    ]) {
      await expect(page.getByRole('link', { name })).toHaveAttribute(
        'href',
        href,
      );
    }
    const noteBox = await note.boundingBox();
    const entryBox = await entry.boundingBox();
    expect(noteBox!.y).toBeLessThan(entryBox!.y);

    await entry.click();
    await expect(page).toHaveURL(/\/newsletters\//);
  });
});
