import { render, screen } from '@testing-library/react';
import { createEntrySummaryMock } from '../testing/entrySummary';
import { AboutPage } from './AboutPage';

describe('AboutPage', () => {
  it('shouldListTheRecentPostsWithFullDates', () => {
    render(
      <AboutPage
        recentPosts={[
          createEntrySummaryMock({
            href: '/blog/dal/',
            title: 'DAL',
            pubDate: new Date('2025-01-15T00:00:00Z'),
          }),
        ]}
      />,
    );

    expect(
      screen.getByRole('link', { name: 'DAL 2025/01/15' }),
    ).toHaveAttribute('href', '/blog/dal/');
  });

  it('shouldShowTheIntroductionAndProjects', () => {
    render(<AboutPage recentPosts={[]} />);

    expect(
      screen.getByRole('heading', { name: 'Marcin Parda' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cockpit API' })).toHaveAttribute(
      'href',
      'https://api.parda.me/api/docs',
    );
    expect(screen.getAllByRole('link', { name: /Code/ })).toHaveLength(3);
  });
});
