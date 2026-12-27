import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import App from './app';
import {
  useHasPermission,
  useUser,
} from '@cockpit-app/shared-react-data-access';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  logoutAndRedirect: vi.fn(),
}));
vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: () => ({ data: [], isLoading: false }),
  useGoalYears: () => ({ data: [] }),
  useYearGoalMutations: () => ({ changeProgress: { mutate: vi.fn() } }),
}));
vi.mock('@cockpit-app/shared-react-data-access', () => ({
  useUser: vi.fn(),
  useHasPermission: vi.fn(),
  tanstackQueryClient: {},
}));

function mockSession(hasPermission: boolean) {
  vi.mocked(useUser).mockReturnValue({
    isLoading: false,
    data: { email: 'me@example.com' },
    error: null,
  } as unknown as ReturnType<typeof useUser>);
  vi.mocked(useHasPermission).mockReturnValue({
    hasPermission,
    isLoading: false,
    isError: false,
  });
}

describe('Year Goals App', () => {
  afterEach(() => vi.clearAllMocks());

  it('opens on the empty Year page for a User who holds the Permission', async () => {
    mockSession(true);

    render(<App />);

    // The page is lazy: its first import can take longer than the default 1 s on a busy CI runner.
    expect(
      await screen.findByText('No goals yet', {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('me@example.com')).toBeInTheDocument();
  });

  it('tells a User without the Permission that they have no access', () => {
    mockSession(false);

    render(<App />);

    expect(screen.getByText(/You have no access to Year Goals/)).toBeVisible();
    expect(screen.queryByText('No goals yet')).not.toBeInTheDocument();
  });
});
