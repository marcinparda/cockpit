import type { EntrySummary } from '../shared/types';

/** The entry a list shows; ui specs can't import data-access's factory, so they build their own. */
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
