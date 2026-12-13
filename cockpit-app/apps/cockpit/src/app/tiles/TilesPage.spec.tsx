import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import type { Tile } from '@cockpit-app/cockpit-data-access';
import { createTileMock } from '@cockpit-app/cockpit-data-access/testing';
import TilesPage from './TilesPage';

// The HTTP boundary is mocked; the real Tiles hooks (cache, optimistic update, rollback) run.
const { mockBaseApi } = vi.hoisted(() => ({
  mockBaseApi: {
    getRequest: vi.fn(),
    putRequest: vi.fn(),
    deleteRequest: vi.fn(),
  },
}));

vi.mock('@cockpit-app/common-shared-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  baseApi: mockBaseApi,
}));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <TilesPage />
    </QueryClientProvider>,
  );
}

const catalog = (): Tile[] => [
  createTileMock({
    key: 'syncthing',
    name: 'Syncthing',
    icon: 'brain',
    sort_order: 0,
  }),
  createTileMock({
    key: 'twodo',
    name: 'Twodo',
    icon: 'check-square',
    sort_order: 1,
  }),
  createTileMock({
    key: 'habits',
    name: 'Habits',
    icon: 'no-such-icon',
    sort_order: 2,
  }),
];

describe('TilesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows skeleton Tiles and the loading subtitle while Tiles load', () => {
    mockBaseApi.getRequest.mockReturnValue(new Promise(() => undefined));

    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Loading your apps…');
    expect(screen.getByRole('heading', { name: 'Apps' })).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('swaps skeletons for Tiles and restores the subtitle once loaded', async () => {
    mockBaseApi.getRequest.mockResolvedValue(catalog());

    renderPage();

    expect(await screen.findByText('Habits')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'All Cockpit apps you have access to.',
    );
    expect(
      document.querySelector('[aria-busy="true"]'),
    ).not.toBeInTheDocument();
  });

  it('renders Tiles in the order returned, with names and links', async () => {
    const [syncthing, twodo, habits] = catalog();
    mockBaseApi.getRequest.mockResolvedValue([
      { ...habits, is_favorite: true },
      syncthing,
      twodo,
    ]);

    renderPage();

    expect(await screen.findByText('Habits')).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      expect.stringContaining('Habits'),
      expect.stringContaining('Syncthing'),
      expect.stringContaining('Twodo'),
    ]);
    expect(links[1]).toHaveAttribute('href', syncthing.url);
  });

  it('shows a filled, pressed star for favorites and an outline one for the rest', async () => {
    const [syncthing, twodo] = catalog();
    mockBaseApi.getRequest.mockResolvedValue([
      { ...twodo, is_favorite: true },
      syncthing,
    ]);

    renderPage();

    const favorite = await screen.findByRole('button', {
      name: 'Remove Twodo from favorites',
    });
    expect(favorite).toHaveAttribute('aria-pressed', 'true');
    expect(favorite.querySelector('svg')).toHaveClass('fill-current');
    const other = screen.getByRole('button', {
      name: 'Add Syncthing to favorites',
    });
    expect(other).toHaveAttribute('aria-pressed', 'false');
    expect(other.querySelector('svg')).not.toHaveClass('fill-current');
  });

  it('starring a Tile moves it to the top at once and does not follow its link', async () => {
    mockBaseApi.getRequest.mockResolvedValueOnce(catalog());
    mockBaseApi.getRequest.mockReturnValue(new Promise(() => undefined));
    mockBaseApi.putRequest.mockReturnValue(new Promise(() => undefined));
    renderPage();
    const habitsLink = (await screen.findByText('Habits')).closest(
      'a',
    ) as HTMLAnchorElement;
    const linkClicks = vi.fn();
    habitsLink.addEventListener('click', linkClicks);

    await userEvent.click(
      screen.getByRole('button', { name: 'Add Habits to favorites' }),
    );

    expect(linkClicks).not.toHaveBeenCalled();
    expect(mockBaseApi.putRequest).toHaveBeenCalledWith(
      '/api/v1/dashboard/tiles/habits/favorite',
      expect.anything(),
      {},
    );
    await waitFor(() =>
      expect(screen.getAllByRole('link')[0]).toHaveTextContent('Habits'),
    );
    expect(
      screen.getByRole('button', { name: 'Remove Habits from favorites' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('un-starring a favorite calls DELETE', async () => {
    const [syncthing, twodo] = catalog();
    mockBaseApi.getRequest.mockResolvedValue([
      { ...twodo, is_favorite: true },
      syncthing,
    ]);
    mockBaseApi.deleteRequest.mockResolvedValue(undefined);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Remove Twodo from favorites',
      }),
    );

    expect(mockBaseApi.deleteRequest).toHaveBeenCalledWith(
      '/api/v1/dashboard/tiles/twodo/favorite',
      expect.anything(),
    );
  });

  it('rolls the order back and shows an error toast when saving fails', async () => {
    mockBaseApi.getRequest.mockResolvedValue(catalog());
    mockBaseApi.putRequest.mockRejectedValue(new Error('boom'));
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add Habits to favorites' }),
    );

    expect(
      await screen.findByText('Could not add Habits to favorites'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual([
      expect.stringContaining('Syncthing'),
      expect.stringContaining('Twodo'),
      expect.stringContaining('Habits'),
    ]);
    expect(
      screen.getByRole('button', { name: 'Add Habits to favorites' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the grid when the refetch after a toggle fails', async () => {
    mockBaseApi.getRequest.mockResolvedValueOnce(catalog());
    mockBaseApi.getRequest.mockRejectedValue(new Error('down'));
    mockBaseApi.putRequest.mockResolvedValue(undefined);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add Habits to favorites' }),
    );

    await waitFor(() =>
      expect(mockBaseApi.getRequest).toHaveBeenCalledTimes(2),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')[0]).toHaveTextContent('Habits');
  });

  it('shows an error with Retry when Tiles fail to load, and Retry refetches', async () => {
    mockBaseApi.getRequest.mockRejectedValueOnce(new Error('down'));
    mockBaseApi.getRequest.mockResolvedValueOnce(catalog());
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not load your apps.');
    expect(screen.getByRole('status')).toHaveTextContent(
      'All Cockpit apps you have access to.',
    );

    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Syncthing')).toBeInTheDocument();
    expect(mockBaseApi.getRequest).toHaveBeenCalledTimes(2);
  });
});
