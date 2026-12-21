import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import {
  previewMagicLink,
  redeemMagicLink,
  magicLinkFailure,
} from '@cockpit-app/common-shared-data-access';
import MagicLinkPage from './page';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  previewMagicLink: vi.fn(),
  redeemMagicLink: vi.fn(),
  magicLinkFailure: vi.fn(),
}));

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

const preview = previewMagicLink as ReturnType<typeof vi.fn>;
const redeem = redeemMagicLink as ReturnType<typeof vi.fn>;
const failure = magicLinkFailure as ReturnType<typeof vi.fn>;
const replace = vi.fn();

describe('MagicLinkPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { replace, search: '?token=abc', pathname: '/magic-link' },
    });
  });

  it('shows who it signs in and does not use the link up by opening', async () => {
    preview.mockResolvedValue('m…@…');
    render(<MagicLinkPage />);

    expect(
      await screen.findByText('Sign in as m…@… on this device'),
    ).toBeInTheDocument();
    expect(preview).toHaveBeenCalledWith('abc');
    expect(redeem).not.toHaveBeenCalled();
  });

  it('signs in on click and goes to the stored redirect', async () => {
    preview.mockResolvedValue('m…@…');
    redeem.mockResolvedValue({
      detail: 'ok',
      redirect_uri: 'https://habits.parda.me/',
    });
    const user = userEvent.setup();
    render(<MagicLinkPage />);

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('https://habits.parda.me/'),
    );
    expect(redeem).toHaveBeenCalledWith('abc');
  });

  it('goes to the Dashboard when no redirect was stored', async () => {
    preview.mockResolvedValue('m…@…');
    redeem.mockResolvedValue({ detail: 'ok', redirect_uri: null });
    const user = userEvent.setup();
    render(<MagicLinkPage />);

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('https://cockpit.parda.me'),
    );
  });

  it.each([
    ['link_expired', 'This link has expired.'],
    ['link_used', 'This link was already used.'],
    ['link_cancelled', /replaced by a newer one/],
  ])(
    'says so when the link is %s and leads back to login',
    async (reason, text) => {
      preview.mockRejectedValue(new Error('HTTP 410'));
      failure.mockReturnValue(reason);
      render(<MagicLinkPage />);

      expect(await screen.findByText(text)).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole('button', { name: 'Return to login' }),
      );
      expect(replace).toHaveBeenCalledWith('/');
    },
  );

  it('says so when the link was used between opening and clicking', async () => {
    preview.mockResolvedValue('m…@…');
    redeem.mockRejectedValue(new Error('HTTP 410'));
    failure.mockReturnValue('link_used');
    const user = userEvent.setup();
    render(<MagicLinkPage />);

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByText('This link was already used.'),
    ).toBeInTheDocument();
  });
});
