import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { getTiles, setTileFavorite } from './api';
import {
  sortTiles,
  tilesQueryKey,
  useSetTileFavorite,
  useTiles,
} from './hooks';
import { createTileMock } from './mocks/tile';
import type { Tile } from './schemas';

vi.mock('./api', () => ({
  getTiles: vi.fn(),
  setTileFavorite: vi.fn(),
}));

const mockGetTiles = vi.mocked(getTiles);
const mockSetTileFavorite = vi.mocked(setTileFavorite);

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
  return { client, wrapper };
}

const catalog = () => [
  createTileMock({ key: 'a', sort_order: 0 }),
  createTileMock({ key: 'b', sort_order: 1 }),
  createTileMock({ key: 'c', sort_order: 2 }),
];

const keys = (tiles: Tile[] | undefined) => tiles?.map((t) => t.key);

describe('sortTiles', () => {
  it('puts favorites first, each group in catalog order', () => {
    const [a, b, c] = catalog();
    const sorted = sortTiles([
      { ...c, is_favorite: true },
      b,
      { ...a, is_favorite: true },
    ]);

    expect(keys(sorted)).toEqual(['a', 'c', 'b']);
  });
});

describe('useTiles', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the Tiles from the API', async () => {
    mockGetTiles.mockResolvedValue(catalog());
    const { wrapper } = setup();

    const { result } = renderHook(() => useTiles(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(keys(result.current.data)).toEqual(['a', 'b', 'c']);
  });
});

describe('useSetTileFavorite', () => {
  beforeEach(() => vi.clearAllMocks());

  it('moves a newly favorited Tile to the top before the request settles', async () => {
    let resolve: () => void = () => undefined;
    mockSetTileFavorite.mockReturnValue(
      new Promise<void>((r) => (resolve = r)),
    );
    mockGetTiles.mockResolvedValue(catalog());
    const { client, wrapper } = setup();
    client.setQueryData(tilesQueryKey, catalog());

    const { result } = renderHook(() => useSetTileFavorite(), { wrapper });
    act(() => result.current.mutate({ key: 'c', isFavorite: true }));

    await waitFor(() =>
      expect(keys(client.getQueryData(tilesQueryKey))).toEqual(['c', 'a', 'b']),
    );
    expect(mockSetTileFavorite).toHaveBeenCalledWith('c', true);
    resolve();
  });

  it('rolls the list back when saving fails', async () => {
    mockSetTileFavorite.mockRejectedValue(new Error('boom'));
    mockGetTiles.mockReturnValue(new Promise(() => undefined));
    const { client, wrapper } = setup();
    client.setQueryData(tilesQueryKey, catalog());

    const { result } = renderHook(() => useSetTileFavorite(), { wrapper });
    act(() => result.current.mutate({ key: 'c', isFavorite: true }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(keys(client.getQueryData(tilesQueryKey))).toEqual(['a', 'b', 'c']);
  });
});
