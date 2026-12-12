import { render, screen } from '@testing-library/react';
import { SiteLayout } from './SiteLayout';

describe('SiteLayout', () => {
  it('shouldMarkTheSectionThePathStartsWithAsCurrent', () => {
    render(<SiteLayout pathname="/newsletters/issue-1/">Content</SiteLayout>);

    expect(screen.getByRole('link', { name: 'News' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Blog' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('shouldLinkEverySectionAndRenderTheContent', () => {
    render(<SiteLayout pathname="/about">Content</SiteLayout>);

    expect(
      screen.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(['/about', '/blog', '/newsletter', '/work']);
    expect(screen.getByRole('main')).toHaveTextContent('Content');
  });
});
