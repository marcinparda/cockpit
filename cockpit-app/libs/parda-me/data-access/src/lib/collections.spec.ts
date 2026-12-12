import { entryPath, feedPath } from './collections';

describe('feedPath', () => {
  it('shouldServeEachCollectionsFeedAtItsOwnPath', () => {
    expect(feedPath('posts')).toBe('/blog.xml');
    expect(feedPath('newsletters')).toBe('/news.xml');
  });
});

describe('entryPath', () => {
  it('shouldPutEachCollectionsEntriesUnderItsPathWithATrailingSlash', () => {
    expect(entryPath('posts', 'dal')).toBe('/blog/dal/');
    expect(entryPath('newsletters', 'issue-1')).toBe('/newsletters/issue-1/');
  });
});
