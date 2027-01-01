import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUser } from '@cockpit-app/shared-react-data-access';
import {
  HttpError,
  logoutAndRedirect,
} from '@cockpit-app/common-shared-data-access';
import { MeepleGate } from './MeepleGate';

vi.mock('@cockpit-app/common-shared-data-access', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@cockpit-app/common-shared-data-access')
  >()),
  logoutAndRedirect: vi.fn(),
}));
vi.mock('@cockpit-app/shared-react-data-access', () => ({ useUser: vi.fn() }));

const refetch = vi.fn();

function mockUser(result: {
  data?: { email: string };
  error?: Error | null;
  isLoading?: boolean;
}) {
  vi.mocked(useUser).mockReturnValue({
    data: undefined,
    error: null,
    isLoading: false,
    refetch,
    ...result,
  } as unknown as ReturnType<typeof useUser>);
}

function renderGate(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MeepleGate>{(user) => <p>Hello {user.email}</p>}</MeepleGate>
    </MemoryRouter>,
  );
}

const expired = new HttpError(401, 'Unauthorized', '');
const offline = new TypeError('Failed to fetch');

describe('MeepleGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('shows the App to a logged-in User', () => {
    mockUser({ data: { email: 'a@b.c' } });

    renderGate();

    expect(screen.getByText('Hello a@b.c')).toBeInTheDocument();
    expect(logoutAndRedirect).not.toHaveBeenCalled();
  });

  it('sends a User without a session to Login', () => {
    mockUser({ error: expired });

    const { container } = renderGate();

    expect(logoutAndRedirect).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it('lets a User with a remembered session in while the network is missing', () => {
    mockUser({ data: { email: 'a@b.c' } });
    renderGate().unmount();
    mockUser({ error: offline });

    renderGate();

    expect(screen.getByText('Hello a@b.c')).toBeInTheDocument();
    expect(logoutAndRedirect).not.toHaveBeenCalled();
  });

  it('says so when the network is missing and nobody has opened Meeple before', () => {
    mockUser({ error: offline });

    renderGate();

    expect(screen.getByText(/offline/i)).toBeInTheDocument();
    expect(logoutAndRedirect).not.toHaveBeenCalled();
  });

  it('forgets the User once the session is gone', () => {
    mockUser({ data: { email: 'a@b.c' } });
    renderGate().unmount();
    mockUser({ error: expired });
    renderGate().unmount();
    mockUser({ error: offline });

    renderGate();

    expect(screen.getByText(/offline/i)).toBeInTheDocument();
  });

  it('does not interrupt a helper in use when the session expires', () => {
    mockUser({ data: { email: 'a@b.c' }, error: expired });

    renderGate('/dice');

    expect(screen.getByText('Hello a@b.c')).toBeInTheDocument();
    expect(logoutAndRedirect).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('checks the login again outside a helper', () => {
    mockUser({ data: { email: 'a@b.c' }, error: expired });

    renderGate('/settings');

    expect(logoutAndRedirect).toHaveBeenCalledTimes(1);
  });

  it('renders nothing while the first check is running', () => {
    mockUser({ isLoading: true });

    const { container } = renderGate();

    expect(container).toBeEmptyDOMElement();
    expect(logoutAndRedirect).not.toHaveBeenCalled();
  });
});
