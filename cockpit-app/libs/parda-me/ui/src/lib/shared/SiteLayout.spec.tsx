import { fireEvent, render, screen, within } from '@testing-library/react';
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

  describe('theme toggle', () => {
    afterEach(() => {
      localStorage.clear();
      document.documentElement.removeAttribute('data-theme');
    });

    it('shouldShowTheToggleInTheHeader', () => {
      render(<SiteLayout pathname="/about">Content</SiteLayout>);

      expect(
        within(screen.getByRole('banner')).getByRole('button', {
          name: 'Toggle dark mode',
        }),
      ).toBeInTheDocument();
    });

    it('shouldSwitchBetweenDarkAndLightAndRememberIt', () => {
      render(<SiteLayout pathname="/about">Content</SiteLayout>);
      const toggle = screen.getByRole('button', { name: 'Toggle dark mode' });

      fireEvent.click(toggle);
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(localStorage.getItem('theme')).toBe('dark');

      fireEvent.click(toggle);
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
      expect(localStorage.getItem('theme')).toBe('light');
    });
  });
});
