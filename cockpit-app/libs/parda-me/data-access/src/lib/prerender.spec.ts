import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { prerenderPaths } from './prerender';

let contentDir: string;

function writeEntry(collection: string, id: string, extra = '') {
  const dir = path.join(contentDir, collection);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, `${id}.md`),
    `---\ntitle: ${id}\npubDate: 2024-01-01\ntags: []\n${extra}---\n`,
  );
}

beforeEach(() => {
  contentDir = mkdtempSync(path.join(tmpdir(), 'parda-me-paths-'));
  writeEntry('posts', 'dal');
  writeEntry('posts', 'unfinished', 'draft: true\n');
  writeEntry('newsletters', 'issue-1');
});

afterEach(() => {
  rmSync(contentDir, { recursive: true, force: true });
});

describe('prerenderPaths', () => {
  it('shouldListTheStaticPathsFeedsAndEveryPublishedPostAndNewsletter', () => {
    const paths = prerenderPaths(contentDir, ['/', '/about', '/blog']);

    expect(paths).toEqual([
      '/',
      '/about',
      '/blog',
      '/blog.xml',
      '/news.xml',
      '/blog/dal',
      '/newsletters/issue-1',
    ]);
  });

  it('shouldListAFeedTheStaticPathsAlreadyHoldOnce', () => {
    const paths = prerenderPaths(contentDir, ['/blog.xml']);

    expect(paths.filter((p) => p === '/blog.xml')).toHaveLength(1);
  });

  it('shouldLeaveOutDrafts', () => {
    expect(prerenderPaths(contentDir, [])).not.toContain('/blog/unfinished');
  });
});
