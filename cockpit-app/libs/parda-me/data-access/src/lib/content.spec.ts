import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findEntry, loadCollection } from './content';

let contentDir: string;

function writeEntry(
  collection: string,
  id: string,
  frontmatter: string,
  body = 'Body',
) {
  const dir = path.join(contentDir, collection);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, `${id}.md`),
    `---\n${frontmatter}\n---\n\n${body}\n`,
  );
}

beforeEach(() => {
  contentDir = mkdtempSync(path.join(tmpdir(), 'parda-me-content-'));
});

afterEach(() => {
  rmSync(contentDir, { recursive: true, force: true });
});

describe('loadCollection', () => {
  it('shouldReturnPostsNewestFirstWithIdsFromFileNames', () => {
    writeEntry(
      'posts',
      'older',
      'title: Older\npubDate: 2024-01-01\ntags: [a]',
    );
    writeEntry(
      'posts',
      'newer',
      'title: Newer\npubDate: 2025-06-01\ntags: [b]',
    );

    const posts = loadCollection(contentDir, 'posts');

    expect(posts.map((post) => post.id)).toEqual(['newer', 'older']);
    expect(posts[0]).toMatchObject({
      title: 'Newer',
      pubDate: new Date('2025-06-01T00:00:00Z'),
      tags: ['b'],
    });
  });

  it('shouldExcludeDrafts', () => {
    writeEntry(
      'posts',
      'published',
      'title: Published\npubDate: 2024-01-01\ntags: []',
    );
    writeEntry(
      'posts',
      'wip',
      'title: Draft\npubDate: 2024-02-01\ntags: []\ndraft: true',
    );

    expect(loadCollection(contentDir, 'posts').map((post) => post.id)).toEqual([
      'published',
    ]);
  });

  it('shouldKeepTheMarkdownBodyAndTheOptionalDescription', () => {
    writeEntry(
      'posts',
      'post',
      'title: Post\npubDate: 2024-01-01\ntags: []\ndescription: Short',
      '## Hello',
    );

    const [post] = loadCollection(contentDir, 'posts');

    expect(post.description).toBe('Short');
    expect(post.body.trim()).toBe('## Hello');
  });

  it('shouldLoadNewsletters', () => {
    writeEntry(
      'newsletters',
      'issue-1',
      'title: Issue 1\npubDate: 2024-01-01\ntags: [news]',
    );

    expect(loadCollection(contentDir, 'newsletters')).toMatchObject([
      { id: 'issue-1', title: 'Issue 1' },
    ]);
  });

  it('shouldFailNamingTheFileWhenFrontmatterIsInvalid', () => {
    writeEntry('posts', 'broken', 'title: Broken\ntags: []');

    expect(() => loadCollection(contentDir, 'posts')).toThrow(/broken\.md/);
  });

  it('shouldIgnoreFilesThatAreNotMarkdown', () => {
    writeEntry('posts', 'post', 'title: Post\npubDate: 2024-01-01\ntags: []');
    mkdirSync(path.join(contentDir, 'posts', 'images'));
    writeFileSync(path.join(contentDir, 'posts', 'images', 'pic.png'), '');

    expect(loadCollection(contentDir, 'posts')).toHaveLength(1);
  });
});

describe('findEntry', () => {
  it('shouldFindAPublishedEntryById', () => {
    writeEntry('posts', 'post', 'title: Post\npubDate: 2024-01-01\ntags: []');

    expect(findEntry(contentDir, 'posts', 'post')?.title).toBe('Post');
  });

  it('shouldNotFindDraftsOrUnknownIds', () => {
    writeEntry(
      'posts',
      'wip',
      'title: Draft\npubDate: 2024-01-01\ntags: []\ndraft: true',
    );

    expect(findEntry(contentDir, 'posts', 'wip')).toBeUndefined();
    expect(findEntry(contentDir, 'posts', 'missing')).toBeUndefined();
  });
});
