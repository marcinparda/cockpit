import { render, screen } from '@testing-library/react';
import { ArticlePage } from './ArticlePage';

describe('ArticlePage', () => {
  it('shouldShowTheDateTitleAndRenderedBody', () => {
    render(
      <ArticlePage
        title="Data Access Layer"
        pubDate={new Date('2025-01-15T00:00:00Z')}
        html="<h2 id='intro'>Intro</h2>"
      />,
    );

    expect(screen.getByText('Jan 15 2025')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Data Access Layer' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Intro' }),
    ).toBeInTheDocument();
  });
});
