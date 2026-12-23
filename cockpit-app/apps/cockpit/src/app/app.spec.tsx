import { fireEvent, render, screen } from '@testing-library/react';
import { vi, describe, it, afterEach, expect } from 'vitest';
import '@testing-library/jest-dom';
import * as useUserModule from '@cockpit-app/shared-react-data-access';
import { createUseUserResultMock } from '@cockpit-app/shared-react-data-access/testing';
import { logoutAndRedirect } from '@cockpit-app/common-shared-data-access';
import App from './app';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  logoutAndRedirect: vi.fn(),
}));

vi.mock('./tiles/TilesPage', () => ({
  default: () => <div data-testid="tiles-page">TilesPage</div>,
}));

function mockUser(data: { email: string } | undefined, isLoading = false) {
  vi.spyOn(useUserModule, 'useUser').mockReturnValue(
    createUseUserResultMock(data, isLoading),
  );
}

describe('App', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing while the user is loading', () => {
    mockUser(undefined, true);
    render(<App />);
    expect(screen.queryByTestId('tiles-page')).not.toBeInTheDocument();
  });

  it('redirects to Login when there is no session', () => {
    mockUser(undefined);
    render(<App />);
    expect(logoutAndRedirect).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('tiles-page')).not.toBeInTheDocument();
  });

  it('renders the Tiles page inside the shared shell', async () => {
    mockUser({ email: 'test@example.com' });
    render(<App />);
    expect(screen.getByRole('link', { name: /cockpit/i })).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(await screen.findByTestId('tiles-page')).toBeInTheDocument();
  });

  it('shows the user exactly once, with one Logout', () => {
    mockUser({ email: 'test@example.com' });
    render(<App />);
    expect(screen.getAllByText(/test@example\.com/)).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Logout' })).toHaveLength(1);
  });

  it('logs out and redirects to Login on Logout click', () => {
    mockUser({ email: 'test@example.com' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(logoutAndRedirect).toHaveBeenCalledOnce();
  });
});
