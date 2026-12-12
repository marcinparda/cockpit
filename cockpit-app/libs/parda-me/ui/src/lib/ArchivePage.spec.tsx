import { render, screen, within } from '@testing-library/react';
import { ArchivePage } from './ArchivePage';

const entries = [
  {
    href: '/blog/c/',
    title: 'Newest',
    pubDate: new Date('2025-02-01T00:00:00Z'),
  },
  {
    href: '/blog/b/',
    title: 'Middle',
    pubDate: new Date('2025-01-15T00:00:00Z'),
  },
  {
    href: '/blog/a/',
    title: 'Oldest',
    pubDate: new Date('2023-12-31T00:00:00Z'),
  },
];

describe('ArchivePage', () => {
  it('shouldGroupEntriesByYearNewestYearFirst', () => {
    const { container } = render(
      <ArchivePage
        heading="Blogposts"
        rss={{ href: '/blog.xml', label: 'Blog RSS' }}
        entries={entries}
      />,
    );

    const years = [...container.querySelectorAll('.grid')];
    expect(years.map((year) => year.firstElementChild?.textContent)).toEqual([
      '2025',
      '2023',
    ]);
    expect(
      within(years[0] as HTMLElement)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Newest02/01', 'Middle01/15']);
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
