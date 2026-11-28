import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useUser } from '@cockpit-app/shared-react-data-access';
import { environments } from '@cockpit-app/shared-utils';
import App from './app';

vi.mock('@cockpit-app/shared-react-data-access', () => ({
  useUser: vi.fn(),
}));

vi.mock('@cockpit-app/cv-feature', () => ({
  CVEditor: () => <div data-testid="cv-editor" />,
}));

type UseUserResult = ReturnType<typeof useUser>;

function mockUser(state: Partial<UseUserResult>) {
  vi.mocked(useUser).mockReturnValue({
    isLoading: false,
    isError: false,
    data: undefined,
    ...state,
  } as UseUserResult);
}

describe('App', () => {
  let location: { href: string };

  beforeEach(() => {
    location = { href: '' };
    vi.spyOn(window, 'location', 'get').mockReturnValue(
      location as unknown as Location,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('logged in', () => {
    beforeEach(() => {
      mockUser({
        data: { email: 'me@example.com' } as UseUserResult['data'],
      });
      render(<App />);
    });

    it('renders the editor inside the App shell named "CV"', () => {
      expect(screen.getByText('CV')).toBeInTheDocument();
      expect(screen.getByTestId('cv-editor')).toBeInTheDocument();
    });

    it('links the logo to the Dashboard', () => {
      expect(screen.getByRole('link', { name: /cockpit/i })).toHaveAttribute(
        'href',
        environments.cockpitUrl,
      );
    });

    it('shows the user menu and the theme toggle in the header', () => {
      expect(screen.getByText('me@example.com')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /logout/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Toggle dark mode' }),
      ).toBeInTheDocument();
    });

    it('does not redirect', () => {
      expect(location.href).toBe('');
    });
  });

  it('shows the skeleton, not the shell, while the user loads', () => {
    mockUser({ isLoading: true });
    render(<App />);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('cv-editor')).not.toBeInTheDocument();
    expect(location.href).toBe('');
  });

  it.each([
    ['there is no session', { data: null }],
    ['the user request fails', { isError: true }],
  ] as const)(
    'sends anonymous visitors to the public CV without the shell when %s',
    (_case, state) => {
      mockUser(state as Partial<UseUserResult>);
      render(<App />);
      expect(location.href).toBe('https://parda.me/cv.pdf');
      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /cockpit/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('cv-editor')).not.toBeInTheDocument();
    },
  );
});
