import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { collectionFeed, entrySummaries, loadArticle } from './articles';

let dir: string;

function writeEntry(
  collection: string,
  id: string,
  frontmatter: string,
  body = '',
) {
  mkdirSync(path.join(dir, collection), { recursive: true });
  writeFileSync(
    path.join(dir, collection, `${id}.md`),
    `---\n${frontmatter}\n---\n${body}`,
  );
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'parda-me-articles-'));
  writeEntry(
    'posts',
    'dal',
    'title: DAL\npubDate: 2025-01-15\ntags: []',
    '## Intro\n\n![Pic](./images/pic.png)',
  );
  writeEntry(
    'posts',
    'wip',
    'title: WIP\npubDate: 2025-02-01\ntags: []\ndraft: true',
  );
  writeEntry(
    'newsletters',
    'issue-1',
    'title: Issue 1\npubDate: 2024-01-01\ntags: []',
  );
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('entrySummaries', () => {
  it('shouldLinkEachPublishedEntryToItsPage', () => {
    expect(entrySummaries(dir, 'posts')).toEqual([
      {
        href: '/blog/dal/',
        title: 'DAL',
        pubDate: new Date('2025-01-15T00:00:00Z'),
      },
    ]);
    expect(entrySummaries(dir, 'newsletters')[0].href).toBe(
      '/newsletters/issue-1/',
    );
  });
});

describe('loadArticle', () => {
  it('shouldRenderTheBodyWithImagesUnderTheCollectionsUrl', async () => {
    const article = await loadArticle(dir, 'posts', 'dal');

    expect(article?.title).toBe('DAL');
    expect(article?.html).toContain('<h2 id="intro">Intro</h2>');
    expect(article?.html).toContain('src="/content/posts/images/pic.png"');
  });

  it('shouldHaveNothingForAnUnknownIdOrADraft', async () => {
    await expect(loadArticle(dir, 'posts', 'missing')).resolves.toBeUndefined();
    await expect(loadArticle(dir, 'posts', 'wip')).resolves.toBeUndefined();
  });
});

describe('collectionFeed', () => {
  it('shouldListThePublishedEntries', () => {
    const xml = collectionFeed(dir, 'posts');

    expect(xml).toContain('<link>https://parda.me/blog/dal/</link>');
    expect(xml).not.toContain('WIP');
  });
});
