import { fireEvent, render, screen } from '@testing-library/react';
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

    it('shouldFollowTheSystemUntilAThemeIsPicked', () => {
      render(<SiteLayout pathname="/about">Content</SiteLayout>);

      expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(document.documentElement).not.toHaveAttribute('data-theme');
    });

    it('shouldSetAndRememberThePickedTheme', () => {
      render(<SiteLayout pathname="/about">Content</SiteLayout>);

      fireEvent.click(screen.getByRole('button', { name: 'Dark' }));

      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(localStorage.getItem('theme')).toBe('dark');
      expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('shouldMarkTheSavedThemeAsPickedOnLoad', () => {
      localStorage.setItem('theme', 'light');

      render(<SiteLayout pathname="/about">Content</SiteLayout>);

      expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('shouldReturnToTheSystemSetting', () => {
      localStorage.setItem('theme', 'dark');
      render(<SiteLayout pathname="/about">Content</SiteLayout>);

      fireEvent.click(screen.getByRole('button', { name: 'System' }));

      expect(document.documentElement).not.toHaveAttribute('data-theme');
      expect(localStorage.getItem('theme')).toBeNull();
    });
  });
});
