import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, afterEach } from 'vitest';
import * as userModule from '@cockpit-app/shared-react-data-access';
import { createUseUserResultMock } from '@cockpit-app/shared-react-data-access/testing';
import { logoutAndRedirect } from '@cockpit-app/common-shared-data-access';
import App from './app';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  logoutAndRedirect: vi.fn(),
}));

vi.mock('@cockpit-app/store-feature', () => ({
  StoreBrowserPage: () => <div data-testid="store-page" />,
}));

function mockUser(data: { email: string } | undefined, isLoading = false) {
  vi.spyOn(userModule, 'useUser').mockReturnValue(
    createUseUserResultMock(data, isLoading),
  );
}

function renderApp() {
  return render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
}

describe('App', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing while the user is loading', () => {
    mockUser(undefined, true);
    renderApp();
    expect(screen.queryByTestId('store-page')).not.toBeInTheDocument();
  });

  it('redirects to Login when there is no session', () => {
    mockUser(undefined);
    renderApp();
    expect(logoutAndRedirect).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('store-page')).not.toBeInTheDocument();
  });

  it('renders the store browser inside the shared shell', () => {
    mockUser({ email: 'me@example.com' });
    renderApp();
    expect(screen.getByRole('link', { name: /cockpit/i })).toBeInTheDocument();
    expect(screen.getByText('Store')).toBeInTheDocument();
    expect(screen.getByText('me@example.com')).toBeInTheDocument();
    expect(screen.getByTestId('store-page')).toBeInTheDocument();
  });

  it('logs out and redirects to Login on Logout click', () => {
    mockUser({ email: 'me@example.com' });
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(logoutAndRedirect).toHaveBeenCalledOnce();
  });
});
