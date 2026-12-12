import type { Article, EntrySummary } from '../articles';

export function createEntrySummaryMock(
  overrides: Partial<EntrySummary> = {},
): EntrySummary {
  return {
    href: `/blog/${crypto.randomUUID()}/`,
    title: 'A post',
    pubDate: new Date('2025-01-15T00:00:00Z'),
    ...overrides,
  };
}

export function createArticleMock(overrides: Partial<Article> = {}): Article {
  return {
    title: 'A post',
    pubDate: new Date('2025-01-15T00:00:00Z'),
    html: '<p>Body</p>',
    ...overrides,
  };
}
