import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHasPermission } from '@cockpit-app/shared-react-data-access';
import { YearGoalsGate } from './YearGoalsGate';

vi.mock('@cockpit-app/shared-react-data-access', () => ({
  useHasPermission: vi.fn(),
}));

function mockPermission(result: {
  hasPermission: boolean;
  isLoading: boolean;
}) {
  vi.mocked(useHasPermission).mockReturnValue({
    isError: false,
    ...result,
  });
}

describe('YearGoalsGate', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the App to a User who holds the Permission', () => {
    mockPermission({ hasPermission: true, isLoading: false });

    render(
      <YearGoalsGate>
        <p>App</p>
      </YearGoalsGate>,
    );

    expect(screen.getByText('App')).toBeInTheDocument();
    expect(useHasPermission).toHaveBeenCalledWith('year_goals', 'read');
  });

  it('tells a User without the Permission that they have no access', () => {
    mockPermission({ hasPermission: false, isLoading: false });

    render(
      <YearGoalsGate>
        <p>App</p>
      </YearGoalsGate>,
    );

    expect(screen.queryByText('App')).not.toBeInTheDocument();
    expect(screen.getByText('No access')).toBeInTheDocument();
    expect(
      screen.getByText(/You have no access to Year Goals/),
    ).toBeInTheDocument();
  });

  it('shows neither the App nor the message while the Permissions load', () => {
    mockPermission({ hasPermission: false, isLoading: true });

    render(
      <YearGoalsGate>
        <p>App</p>
      </YearGoalsGate>,
    );

    expect(screen.queryByText('App')).not.toBeInTheDocument();
    expect(screen.queryByText('No access')).not.toBeInTheDocument();
  });
});
