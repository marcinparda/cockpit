// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isRouteErrorResponse } from 'react-router';
import {
  entrySummaries,
  feedPath,
  feedResponse,
  loadArticle,
} from './content.server';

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
  dir = mkdtempSync(path.join(tmpdir(), 'parda-me-app-'));
  writeEntry(
    'posts',
    'dal',
    'title: DAL\npubDate: 2025-01-15\ntags: []',
    '## Intro\n\n![Pic](./images/pic.png)',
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
  it('shouldLinkEachEntryToItsPageWithATrailingSlash', () => {
    expect(entrySummaries('posts', dir)).toEqual([
      {
        href: '/blog/dal/',
        title: 'DAL',
        pubDate: new Date('2025-01-15T00:00:00Z'),
      },
    ]);
    expect(entrySummaries('newsletters', dir)[0].href).toBe(
      '/newsletters/issue-1/',
    );
  });
});

describe('loadArticle', () => {
  it('shouldRenderTheBodyWithImagesUnderTheCollectionsUrl', async () => {
    const article = await loadArticle('posts', 'dal', dir);

    expect(article.title).toBe('DAL');
    expect(article.html).toContain('<h2 id="intro">Intro</h2>');
    expect(article.html).toContain('src="/content/posts/images/pic.png"');
  });

  it('shouldThrowA404ForAnUnknownId', async () => {
    const error = await loadArticle('posts', 'missing', dir).catch(
      (e: unknown) => e,
    );

    expect(error).toMatchObject({ init: { status: 404 } });
    expect(isRouteErrorResponse(error)).toBe(false);
  });
});

describe('feedPath', () => {
  it('shouldServeEachCollectionsFeedAtItsOwnPath', () => {
    expect(feedPath('posts')).toBe('/blog.xml');
    expect(feedPath('newsletters')).toBe('/news.xml');
  });
});

describe('feedResponse', () => {
  it('shouldServeTheCollectionsRssFeed', async () => {
    const response = feedResponse('newsletters', dir);

    expect(response.headers.get('Content-Type')).toBe(
      'application/rss+xml; charset=utf-8',
    );
    const xml = await response.text();
    expect(xml).toContain('<title>parda.me | News</title>');
    expect(xml).toContain('<link>https://parda.me/newsletters/issue-1/</link>');
  });
});
