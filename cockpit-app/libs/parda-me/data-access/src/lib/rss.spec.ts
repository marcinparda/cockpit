import type { ContentEntry } from './content';
import { renderFeed } from './rss';

function createEntryMock(overrides: Partial<ContentEntry> = {}): ContentEntry {
  return {
    id: crypto.randomUUID(),
    title: 'A post',
    pubDate: new Date('2025-01-15T00:00:00Z'),
    tags: [],
    body: '',
    ...overrides,
  };
}

describe('renderFeed', () => {
  it('shouldRenderAnRss2ChannelWithTheCollectionsFeedMetadata', () => {
    const xml = renderFeed('posts', []);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0">');
    expect(xml).toContain('<title>parda.me | Blog</title>');
    expect(xml).toContain(
      '<description>Typescript tech blog &amp; newsletter</description>',
    );
    expect(xml).toContain('<link>https://parda.me/</link>');
    expect(xml).toContain('<language>en-us</language>');
  });

  it('shouldLinkEachItemToItsPageByContentId', () => {
    const xml = renderFeed('posts', [
      createEntryMock({
        id: 'dal',
        title: 'Data <Access> Layer',
        description: 'About DAL',
      }),
    ]);

    expect(xml).toContain(
      '<item><title>Data &lt;Access&gt; Layer</title>' +
        '<link>https://parda.me/blog/dal/</link>' +
        '<guid isPermaLink="true">https://parda.me/blog/dal/</guid>' +
        '<description>About DAL</description>' +
        '<pubDate>Wed, 15 Jan 2025 00:00:00 GMT</pubDate></item>',
    );
  });

  it('shouldLinkNewslettersUnderNewsletters', () => {
    const xml = renderFeed('newsletters', [createEntryMock({ id: 'issue-1' })]);

    expect(xml).toContain('<title>parda.me | News</title>');
    expect(xml).toContain('<link>https://parda.me/newsletters/issue-1/</link>');
  });

  it('shouldLeaveOutAMissingDescription', () => {
    const xml = renderFeed('posts', [createEntryMock({ id: 'x' })]);

    expect(xml).not.toMatch(/<item>.*<description>/);
  });

  it('shouldFailWhenAnItemHasNoId', () => {
    expect(() => renderFeed('posts', [createEntryMock({ id: '' })])).toThrow(
      /no id/,
    );
  });
});
