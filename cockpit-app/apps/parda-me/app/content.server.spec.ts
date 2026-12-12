// @vitest-environment node
// What the App adds on top of parda-me-data-access (which tests the content itself): a 404 for a
// missing article, the RSS response, and the feed path route modules link to.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  entrySummaries,
  feedPath,
  feedResponse,
  loadArticle,
} from './content.server';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'parda-me-app-'));
  mkdirSync(path.join(dir, 'posts'), { recursive: true });
  writeFileSync(
    path.join(dir, 'posts', 'dal.md'),
    '---\ntitle: DAL\npubDate: 2025-01-15\ntags: []\n---\nBody',
  );
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('entrySummaries', () => {
  it('shouldListTheContentDirsEntries', () => {
    expect(entrySummaries('posts', dir).map((entry) => entry.href)).toEqual([
      '/blog/dal/',
    ]);
  });
});

describe('loadArticle', () => {
  it('shouldReturnAPublishedArticle', async () => {
    await expect(loadArticle('posts', 'dal', dir)).resolves.toMatchObject({
      title: 'DAL',
    });
  });

  it('shouldThrowA404ForAnUnknownId', async () => {
    const error = await loadArticle('posts', 'missing', dir).catch(
      (e: unknown) => e,
    );

    expect(error).toMatchObject({ init: { status: 404 } });
  });
});

describe('feedResponse', () => {
  it('shouldServeTheFeedAsRss', async () => {
    const response = feedResponse('posts', dir);

    expect(response.headers.get('Content-Type')).toBe(
      'application/rss+xml; charset=utf-8',
    );
    expect(await response.text()).toContain(
      '<link>https://parda.me/blog/dal/</link>',
    );
  });
});

describe('feedPath', () => {
  it('shouldGiveEachCollectionsFeedPath', () => {
    expect(feedPath('posts')).toBe('/blog.xml');
    expect(feedPath('newsletters')).toBe('/news.xml');
  });
});
