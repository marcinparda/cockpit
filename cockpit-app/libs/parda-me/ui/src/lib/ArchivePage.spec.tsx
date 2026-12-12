import { render, screen, within } from '@testing-library/react';
import { ArchivePage } from './ArchivePage';
import { createEntrySummaryMock } from './testing/entrySummary';

describe('ArchivePage', () => {
  it('shouldGroupEntriesByYearNewestYearFirst', () => {
    render(
      <ArchivePage
        heading="Blogposts"
        rss={{ href: '/blog.xml', label: 'Blog RSS' }}
        entries={[
          createEntrySummaryMock({
            title: 'Newest',
            pubDate: new Date('2025-02-01T00:00:00Z'),
          }),
          createEntrySummaryMock({
            title: 'Middle',
            pubDate: new Date('2025-01-15T00:00:00Z'),
          }),
          createEntrySummaryMock({
            title: 'Oldest',
            pubDate: new Date('2023-12-31T00:00:00Z'),
          }),
        ]}
      />,
    );

    const years = screen.getAllByRole('region');
    expect(years.map((year) => year.getAttribute('aria-label'))).toEqual([
      '2025',
      '2023',
    ]);
    expect(
      within(years[0])
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Newest02/01', 'Middle01/15']);
    expect(
      within(years[1]).getByRole('link', { name: 'Oldest 12/31' }),
    ).toBeInTheDocument();
  });

  it('shouldShowTheHeadingAndRssLink', () => {
    render(
      <ArchivePage
        heading="News"
        rss={{ href: '/news.xml', label: 'News RSS' }}
        entries={[]}
      />,
    );

    expect(screen.getByRole('heading', { name: 'News' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'News RSS' })).toHaveAttribute(
      'href',
      '/news.xml',
    );
  });
});
