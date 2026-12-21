import { render, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  getMagicLinkAvailability,
  isLoggedIn,
  previewMagicLink,
} from '@cockpit-app/common-shared-data-access';
import { App } from './app';
import { vi, describe, beforeEach, it, expect } from 'vitest';

vi.mock('@cockpit-app/common-shared-data-access');

vi.mock('@cockpit-app/shared-utils', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    environments: {
      cockpitUrl: 'https://cockpit.parda.me',
      mode: 'production',
    },
  };
});

vi.mock('@cockpit-app/shared-react-ui', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, ThemeToggle: () => <div data-testid="theme-toggle" /> };
});

const mockIsLoggedIn = isLoggedIn as unknown as ReturnType<typeof vi.fn>;

const mockReplace = vi.fn();
Object.defineProperty(window, 'location', {
  value: { replace: mockReplace, search: '' },
  writable: true,
});

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getMagicLinkAvailability).mockResolvedValue(false);
  });

  it('redirects to cockpit if user is logged in', async () => {
    mockIsLoggedIn.mockResolvedValue(true);
    render(<App />);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('https://cockpit.parda.me');
    });
  });

  it('redirects to an allowed redirect_uri without showing the form', async () => {
    window.location.search = `?redirect_uri=${encodeURIComponent('https://habits.parda.me/stats?x=1#top')}`;
    mockIsLoggedIn.mockResolvedValue(true);
    const { queryByText } = render(<App />);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        'https://habits.parda.me/stats?x=1#top',
      );
    });
    expect(queryByText('Login to Cockpit')).not.toBeInTheDocument();
    window.location.search = '';
  });

  it('renders LoginPage if user is not logged in', async () => {
    mockIsLoggedIn.mockRejectedValue(new Error('Not logged in'));
    const { findByText } = render(<App />);

    // Check for a unique heading in the login page
    expect(await findByText('Login to Cockpit')).toBeInTheDocument();
  });

  it('renders the magic link page on /magic-link without checking the session', async () => {
    window.location.pathname = '/magic-link';
    window.location.search = '?token=abc';
    vi.mocked(previewMagicLink).mockResolvedValue('m…@…');
    const { findByText } = render(<App />);

    expect(
      await findByText('Sign in as m…@… on this device'),
    ).toBeInTheDocument();
    expect(mockIsLoggedIn).not.toHaveBeenCalled();
    window.location.pathname = '';
    window.location.search = '';
  });
});
