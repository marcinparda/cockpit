import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { LoginForm } from './LoginForm';
import {
  getMagicLinkAvailability,
  login,
  magicLinkFailure,
  redeemMagicLinkCode,
  requestMagicLink,
} from '@cockpit-app/common-shared-data-access';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  login: vi.fn(),
  getMagicLinkAvailability: vi.fn(),
  requestMagicLink: vi.fn(),
  redeemMagicLinkCode: vi.fn(),
  magicLinkFailure: vi.fn(),
}));

vi.mock('@cockpit-app/shared-utils', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    cn: (...args: string[]) => args.filter(Boolean).join(' '),
    environments: {
      cockpitUrl: 'https://cockpit.parda.me',
      mode: 'production',
    },
  };
});

vi.mock('@cockpit-app/shared-react-ui', () => ({
  Label: ({ children, htmlFor }: any) => (
    <label htmlFor={htmlFor}>{children}</label>
  ),
  Input: (props: any) => <input {...props} />,
  Button: ({ children, type, disabled, className, onClick }: any) => (
    <button
      type={type}
      disabled={disabled}
      className={className}
      onClick={onClick}
    >
      {children}
    </button>
  ),
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

describe('LoginForm', () => {
  const mockLogin = login as ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetAllMocks();
    (getMagicLinkAvailability as ReturnType<typeof vi.fn>).mockResolvedValue(
      false,
    );
  });

  it('renders email input', () => {
    render(<LoginForm />);
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('renders password input', () => {
    render(<LoginForm />);
    expect(
      screen.getByRole('textbox', { hidden: true }) ||
        document.querySelector('input[type="password"]'),
    ).toBeTruthy();
    const passwordInput = document.querySelector('input[type="password"]');
    expect(passwordInput).toBeInTheDocument();
  });

  it('renders submit button with Login text', () => {
    render(<LoginForm />);
    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
  });

  it('shows error message when login returns false', async () => {
    mockLogin.mockResolvedValue(false);
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText('Email'), 'test@example.com');
    await user.type(
      document.querySelector('input[type="password"]')!,
      'wrongpassword',
    );
    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(
      await screen.findByText('Invalid email or password'),
    ).toBeInTheDocument();
  });

  it('does not show error message initially', () => {
    render(<LoginForm />);
    expect(
      screen.queryByText('Invalid email or password'),
    ).not.toBeInTheDocument();
  });

  it('shows success message when login succeeds', async () => {
    mockLogin.mockResolvedValue({ detail: 'ok' });
    // Override window.location entirely to allow replace mock
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { replace: vi.fn() },
    });
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText('Email'), 'test@example.com');
    await user.type(
      document.querySelector('input[type="password"]')!,
      'correctpassword',
    );
    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(await screen.findByText('Login successful!')).toBeInTheDocument();
  });

  describe('redirect after login', () => {
    const submit = async () => {
      mockLogin.mockResolvedValue(true);
      const user = userEvent.setup();
      render(<LoginForm />);
      await user.type(screen.getByLabelText('Email'), 'test@example.com');
      await user.type(
        document.querySelector('input[type="password"]')!,
        'correctpassword',
      );
      await user.click(screen.getByRole('button', { name: 'Login' }));
    };

    it('goes to an allowed redirect_uri exactly as given', async () => {
      const replace = vi.fn();
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: {
          replace,
          search: `?redirect_uri=${encodeURIComponent('https://habits.parda.me/stats?x=1#top')}`,
        },
      });
      await submit();
      await waitFor(() =>
        expect(replace).toHaveBeenCalledWith(
          'https://habits.parda.me/stats?x=1#top',
        ),
      );
    });

    it('goes to cockpitUrl without redirect_uri', async () => {
      const replace = vi.fn();
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { replace, search: '' },
      });
      await submit();
      await waitFor(() =>
        expect(replace).toHaveBeenCalledWith('https://cockpit.parda.me'),
      );
    });

    it('falls back to cockpitUrl for a rejected redirect_uri', async () => {
      const replace = vi.fn();
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { replace, search: '?redirect_uri=https://evil.com/' },
      });
      await submit();
      await waitFor(() =>
        expect(replace).toHaveBeenCalledWith('https://cockpit.parda.me'),
      );
    });
  });

  describe('magic link', () => {
    const mockAvailability = getMagicLinkAvailability as ReturnType<
      typeof vi.fn
    >;
    const mockRequest = requestMagicLink as ReturnType<typeof vi.fn>;
    const mockRedeemCode = redeemMagicLinkCode as ReturnType<typeof vi.fn>;
    const mockFailure = magicLinkFailure as ReturnType<typeof vi.fn>;
    const replace = vi.fn();

    beforeEach(() => {
      mockAvailability.mockResolvedValue(true);
      mockRequest.mockResolvedValue({ detail: 'ok', request_id: 'req-1' });
      replace.mockClear();
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { replace, search: '' },
      });
    });

    const LOGIN_WITH_EMAIL = { name: 'Login with email' };
    const SEND = { name: 'Email me a sign-in link' };

    it('shows Login with email next to Login when available', async () => {
      render(<LoginForm />);
      expect(
        await screen.findByRole('button', LOGIN_WITH_EMAIL),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
    });

    it('hides Login with email when magic links are unavailable', async () => {
      mockAvailability.mockResolvedValue(false);
      render(<LoginForm />);
      await waitFor(() => expect(mockAvailability).toHaveBeenCalled());
      expect(
        screen.queryByRole('button', LOGIN_WITH_EMAIL),
      ).not.toBeInTheDocument();
    });

    it('hides Login with email when the availability check fails', async () => {
      mockAvailability.mockRejectedValue(new Error('down'));
      render(<LoginForm />);
      await waitFor(() => expect(mockAvailability).toHaveBeenCalled());
      expect(
        screen.queryByRole('button', LOGIN_WITH_EMAIL),
      ).not.toBeInTheDocument();
    });

    it('opens a form with only the email', async () => {
      const user = userEvent.setup();
      render(<LoginForm />);
      await user.click(await screen.findByRole('button', LOGIN_WITH_EMAIL));

      expect(screen.getByText('Login with email')).toBeInTheDocument();
      expect(screen.getByLabelText('Email')).toBeRequired();
      expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
      expect(screen.getByRole('button', SEND)).toBeInTheDocument();
      expect(mockRequest).not.toHaveBeenCalled();
    });

    it('carries an email typed in the password form over', async () => {
      const user = userEvent.setup();
      render(<LoginForm />);
      await user.type(screen.getByLabelText('Email'), 'me@parda.me');
      await user.click(await screen.findByRole('button', LOGIN_WITH_EMAIL));

      expect(screen.getByLabelText('Email')).toHaveValue('me@parda.me');
    });

    it('goes back to the password form from the email form', async () => {
      const user = userEvent.setup();
      render(<LoginForm />);
      await user.click(await screen.findByRole('button', LOGIN_WITH_EMAIL));
      await user.click(
        screen.getByRole('button', { name: 'Back to password' }),
      );

      expect(screen.getByText('Login to Cockpit')).toBeInTheDocument();
      expect(screen.getByLabelText('Password')).toBeInTheDocument();
    });

    const requestLink = async () => {
      const user = userEvent.setup();
      render(<LoginForm />);
      await user.click(await screen.findByRole('button', LOGIN_WITH_EMAIL));
      await user.type(screen.getByLabelText('Email'), 'me@parda.me');
      await user.click(screen.getByRole('button', SEND));
      return user;
    };

    it('says so when the link could not be sent', async () => {
      mockRequest.mockRejectedValue(new Error('HTTP 503'));
      await requestLink();

      expect(
        await screen.findByText("Couldn't send the link. Please try again."),
      ).toBeInTheDocument();
      expect(screen.getByText('Login with email')).toBeInTheDocument();
    });

    it('turns into Check your email after requesting a link', async () => {
      await requestLink();

      expect(await screen.findByText('Check your email')).toBeInTheDocument();
      expect(mockRequest).toHaveBeenCalledWith(
        'me@parda.me',
        'https://cockpit.parda.me',
      );
      expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Resend the link' }),
      ).toBeInTheDocument();
    });

    it('resends the link to the same email', async () => {
      const user = await requestLink();
      await user.click(
        await screen.findByRole('button', { name: 'Resend the link' }),
      );
      await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));
      expect(mockRequest).toHaveBeenLastCalledWith(
        'me@parda.me',
        'https://cockpit.parda.me',
      );
    });

    it('goes back to the password form', async () => {
      const user = await requestLink();
      await user.click(
        await screen.findByRole('button', { name: 'Back to password' }),
      );
      expect(await screen.findByText('Login to Cockpit')).toBeInTheDocument();
    });

    it('signs in with the code and goes to the stored redirect', async () => {
      mockRedeemCode.mockResolvedValue({
        detail: 'ok',
        redirect_uri: 'https://habits.parda.me/stats',
      });
      const user = await requestLink();
      await user.type(await screen.findByLabelText('6-digit code'), '123456');
      await user.click(
        screen.getByRole('button', { name: 'Sign in with code' }),
      );

      await waitFor(() =>
        expect(replace).toHaveBeenCalledWith('https://habits.parda.me/stats'),
      );
      expect(mockRedeemCode).toHaveBeenCalledWith('req-1', '123456');
    });

    it('says the code is wrong', async () => {
      mockRedeemCode.mockRejectedValue(new Error('HTTP 400'));
      mockFailure.mockReturnValue('code_wrong');
      const user = await requestLink();
      await user.type(await screen.findByLabelText('6-digit code'), '000000');
      await user.click(
        screen.getByRole('button', { name: 'Sign in with code' }),
      );

      expect(await screen.findByText(/That code is wrong/)).toBeInTheDocument();
      expect(replace).not.toHaveBeenCalled();
    });

    it('asks for a new link once the request is cancelled', async () => {
      mockRedeemCode.mockRejectedValue(new Error('HTTP 410'));
      mockFailure.mockReturnValue('link_cancelled');
      const user = await requestLink();
      await user.type(await screen.findByLabelText('6-digit code'), '000000');
      await user.click(
        screen.getByRole('button', { name: 'Sign in with code' }),
      );

      expect(await screen.findByText(/Request a new link/)).toBeInTheDocument();
    });
  });
});
