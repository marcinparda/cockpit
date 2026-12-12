import { entryPath } from './collections';

describe('entryPath', () => {
  it('shouldPutEachCollectionsEntriesUnderItsPathWithATrailingSlash', () => {
    expect(entryPath('posts', 'dal')).toBe('/blog/dal/');
    expect(entryPath('newsletters', 'issue-1')).toBe('/newsletters/issue-1/');
  });
});
