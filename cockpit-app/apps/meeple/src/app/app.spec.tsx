import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import App from './app';
import { useUser } from '@cockpit-app/shared-react-data-access';

vi.mock('@cockpit-app/common-shared-data-access', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@cockpit-app/common-shared-data-access')
  >()),
  logoutAndRedirect: vi.fn(),
}));
vi.mock('@cockpit-app/shared-react-data-access', () => ({
  useUser: vi.fn(),
  tanstackQueryClient: {},
}));

describe('Meeple App', () => {
  afterEach(() => vi.clearAllMocks());

  it('opens on the home screen for a logged-in User, without any Permission or User menu', async () => {
    vi.mocked(useUser).mockReturnValue({
      isLoading: false,
      data: { email: 'me@example.com' },
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useUser>);

    render(<App />);

    expect(screen.queryByText('me@example.com')).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Settings' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Turn timer' })).toBeVisible();
  });
});
